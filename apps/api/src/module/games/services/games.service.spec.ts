import { Types } from "mongoose";
import { GamesService } from "./games.service";

const createService = (aggregate: jest.Mock, platforms: object) =>
  new GamesService(
    { aggregate } as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    platforms as never,
    {} as never,
    {} as never
  );

const platformsModel = (rows: unknown[]) => ({
  find: jest.fn(() => ({ lean: () => Promise.resolve(rows) })),
});

describe("GamesService platform counts", () => {
  it("drops a counted platform id that has no Platform document", async () => {
    const linkedId = new Types.ObjectId();
    const missingId = new Types.ObjectId();
    const aggregate = jest.fn(() =>
      Promise.resolve([
        { _id: linkedId, count: 12 },
        { _id: missingId, count: 7 },
      ])
    );
    const platforms = platformsModel([
      { _id: linkedId, slug: "nes" },
      { _id: missingId, slug: "" },
    ]);
    const service = createService(aggregate, platforms);

    await expect(service.getTotalGamesCountByPlatform()).resolves.toEqual([
      { platform: "nes", count: 12 },
    ]);
  });

  it("keeps the count order and matches string platform ids too", async () => {
    const firstId = new Types.ObjectId();
    const secondId = new Types.ObjectId();
    const aggregate = jest.fn(() =>
      Promise.resolve([
        { _id: secondId.toString(), count: 30 },
        { _id: firstId, count: 4 },
      ])
    );
    const platforms = platformsModel([
      { _id: secondId, slug: "pc" },
      { _id: firstId, slug: "snes" },
    ]);
    const service = createService(aggregate, platforms);

    await expect(service.getTotalGamesCountByPlatform()).resolves.toEqual([
      { platform: "pc", count: 30 },
      { platform: "snes", count: 4 },
    ]);
  });

  it("skips the platform lookup when no game has a platform", async () => {
    const aggregate = jest.fn(() => Promise.resolve([]));
    const platforms = platformsModel([]);
    const service = createService(aggregate, platforms);

    await expect(service.getTotalGamesCountByPlatform()).resolves.toEqual([]);
    expect(platforms.find).not.toHaveBeenCalled();
  });
});
