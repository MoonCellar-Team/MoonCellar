import type { Connection } from "mongoose";
import { withDbLock } from "./cron-mutex";

const fakeCollection = () => ({
  findOneAndUpdate: jest.fn().mockResolvedValue(null),
  findOne: jest.fn().mockResolvedValue(null),
  updateOne: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
  deleteOne: jest.fn().mockResolvedValue({ deletedCount: 1 }),
});

const connectionWith = (collection: ReturnType<typeof fakeCollection>) =>
  ({ collection: () => collection }) as unknown as Connection;

describe("withDbLock", () => {
  it("records the host and the process that hold the lease, then releases it", async () => {
    const collection = fakeCollection();
    const run = jest.fn().mockResolvedValue("done");

    await expect(
      withDbLock(connectionWith(collection), "conflicts-ai", run)
    ).resolves.toEqual({ locked: true, result: "done", holder: null });

    const [filter, update] = collection.findOneAndUpdate.mock.calls[0];
    expect(filter._id).toBe("conflicts-ai");
    expect(update.$set).toEqual({
      owner: expect.any(String),
      host: expect.any(String),
      pid: process.pid,
      lockedUntil: expect.any(Date),
    });
    expect(collection.deleteOne).toHaveBeenCalledWith({
      _id: "conflicts-ai",
      owner: update.$set.owner,
    });
  });

  it("takes over a lock document that carries no lease date", async () => {
    const collection = fakeCollection();

    await withDbLock(connectionWith(collection), "conflicts-ai", async () => {
      return null;
    });

    expect(collection.findOneAndUpdate.mock.calls[0][0].$or).toEqual([
      { lockedUntil: { $lt: expect.any(Date) } },
      { lockedUntil: { $exists: false } },
    ]);
  });

  it("names the process that holds a live lease", async () => {
    const collection = fakeCollection();
    const run = jest.fn();
    collection.findOneAndUpdate.mockRejectedValue({ code: 11000 });
    collection.findOne.mockResolvedValue({
      _id: "conflicts-ai",
      owner: "other",
      host: "mooncellar-server",
      pid: 4242,
      lockedUntil: new Date("2026-11-30T21:00:00.000Z"),
    });

    await expect(
      withDbLock(connectionWith(collection), "conflicts-ai", run)
    ).resolves.toEqual({
      locked: false,
      holder: {
        host: "mooncellar-server",
        pid: 4242,
        lockedUntil: "2026-11-30T21:00:00.000Z",
      },
    });
    expect(run).not.toHaveBeenCalled();
    expect(collection.deleteOne).not.toHaveBeenCalled();
  });

  it("answers without a holder when the live lock cannot be read", async () => {
    const collection = fakeCollection();
    collection.findOneAndUpdate.mockRejectedValue({ code: 11000 });
    collection.findOne.mockRejectedValue(new Error("connection lost"));

    await expect(
      withDbLock(connectionWith(collection), "conflicts-ai", async () => null)
    ).resolves.toEqual({ locked: false, holder: null });
  });

  it("passes every other failure through", async () => {
    const collection = fakeCollection();
    collection.findOneAndUpdate.mockRejectedValue(new Error("not primary"));

    await expect(
      withDbLock(connectionWith(collection), "conflicts-ai", async () => null)
    ).rejects.toThrow("not primary");
  });
});
