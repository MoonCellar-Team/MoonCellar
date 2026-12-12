import type { Connection } from "mongoose";
import { readFlag, writeFlag } from "./runtime-flags";

const connectionOf = (collection: Record<string, jest.Mock>) =>
  ({ collection: () => collection }) as unknown as Connection;

describe("runtime flags", () => {
  it("reads a flag a previous process stored", async () => {
    const findOne = jest.fn().mockResolvedValue({ _id: "done" });
    const connection = connectionOf({ findOne });

    await expect(readFlag(connection, "done")).resolves.toBe(true);
    expect(findOne).toHaveBeenCalledWith(
      { _id: "done" },
      { projection: { _id: 1 } }
    );
  });

  it("answers false for a flag nobody stored", async () => {
    const connection = connectionOf({
      findOne: jest.fn().mockResolvedValue(null),
    });

    await expect(readFlag(connection, "done")).resolves.toBe(false);
  });

  it("stores a flag with an upsert", async () => {
    const updateOne = jest.fn().mockResolvedValue({});
    const connection = connectionOf({ updateOne });

    await writeFlag(connection, "done");

    const [filter, update, options] = updateOne.mock.calls[0];

    expect(filter).toEqual({ _id: "done" });
    expect(update.$set.since).toBeInstanceOf(Date);
    expect(options).toEqual({ upsert: true });
  });
});
