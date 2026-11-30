import { randomUUID } from "node:crypto";
import { hostname } from "node:os";
import type { Connection } from "mongoose";

const DB_LOCK_TTL_MS = 10 * 60 * 1000;
const DUPLICATE_KEY = 11000;
const HOST = hostname();

type TLockDocument = {
  _id: string;
  owner: string;
  host?: string;
  pid?: number;
  lockedUntil?: Date;
};

export type TDbLockHolder = {
  host: string;
  pid: number | null;
  lockedUntil: string | null;
};

export type TDbLockResult<T> =
  | { locked: true; result: T; holder: null }
  | { locked: false; holder: TDbLockHolder | null };

let cronQueue: Promise<unknown> = Promise.resolve();

export function runCronExclusive<T>(fn: () => Promise<T>): Promise<T> {
  const run = cronQueue.then(fn);
  cronQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

const holderOf = (lock: TLockDocument | null): TDbLockHolder | null =>
  lock
    ? {
        host: lock.host ?? "an unknown host",
        pid: typeof lock.pid === "number" ? lock.pid : null,
        lockedUntil:
          lock.lockedUntil instanceof Date
            ? lock.lockedUntil.toISOString()
            : null,
      }
    : null;

export async function withDbLock<T>(
  connection: Connection,
  name: string,
  fn: () => Promise<T>
): Promise<TDbLockResult<T>> {
  const locks = connection.collection<TLockDocument>("locks");
  const owner = randomUUID();
  const lease = () => new Date(Date.now() + DB_LOCK_TTL_MS);

  try {
    await locks.findOneAndUpdate(
      {
        _id: name,
        $or: [
          { lockedUntil: { $lt: new Date() } },
          { lockedUntil: { $exists: false } },
        ],
      },
      {
        $set: {
          owner,
          host: HOST,
          pid: process.pid,
          lockedUntil: lease(),
        },
      },
      { upsert: true }
    );
  } catch (err) {
    if ((err as { code?: number }).code === DUPLICATE_KEY) {
      const lock = await locks
        .findOne({ _id: name })
        .catch(() => null);
      return { locked: false, holder: holderOf(lock) };
    }
    throw err;
  }

  const renew = setInterval(() => {
    locks
      .updateOne({ _id: name, owner }, { $set: { lockedUntil: lease() } })
      .catch(() => undefined);
  }, DB_LOCK_TTL_MS / 3);

  try {
    return { locked: true, result: await fn(), holder: null };
  } finally {
    clearInterval(renew);
    await locks.deleteOne({ _id: name, owner }).catch(() => undefined);
  }
}
