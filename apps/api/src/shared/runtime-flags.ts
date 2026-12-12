import type { Connection } from "mongoose";

const FLAGS_COLLECTION = "flags";

type TFlagDocument = {
  _id: string;
  since?: Date;
};

const flagsOf = (connection: Connection) =>
  connection.collection<TFlagDocument>(FLAGS_COLLECTION);

export const readFlag = async (
  connection: Connection,
  name: string
): Promise<boolean> => {
  const flag = await flagsOf(connection).findOne(
    { _id: name },
    { projection: { _id: 1 } }
  );

  return flag !== null;
};

export const writeFlag = async (
  connection: Connection,
  name: string
): Promise<void> => {
  await flagsOf(connection).updateOne(
    { _id: name },
    { $set: { since: new Date() } },
    { upsert: true }
  );
};
