import { NotFoundException } from "@nestjs/common";
import { AdminService } from "./admin.service";

const createService = ({
  users = {},
  games = {},
  playthroughs = {},
}: {
  users?: object;
  games?: object;
  playthroughs?: object;
}) => {
  return new AdminService(
    users as never,
    {} as never,
    games as never,
    playthroughs as never,
    {} as never
  );
};

describe("AdminService.getGameById", () => {
  it("returns the untrimmed game document", async () => {
    const game = {
      _id: "653f1f77bcf86cd799439011",
      slug: "doom",
      igdb: { gameId: 1234, genres: [5, 8], hypes: 3 },
    };
    const findById = jest
      .fn()
      .mockReturnValue({ lean: jest.fn().mockResolvedValue(game) });

    const result = await createService({ games: { findById } }).getGameById(
      "653f1f77bcf86cd799439011"
    );

    expect(findById).toHaveBeenCalledWith("653f1f77bcf86cd799439011");
    expect(result.igdb.genres).toEqual([5, 8]);
    expect(result.igdb.hypes).toBe(3);
  });

  it("throws NotFoundException for a missing game", async () => {
    const findById = jest
      .fn()
      .mockReturnValue({ lean: jest.fn().mockResolvedValue(null) });

    await expect(
      createService({ games: { findById } }).getGameById(
        "653f1f77bcf86cd799439011"
      )
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe("AdminService.getAllUsers", () => {
  it("attaches distinct playthrough games count to each user", async () => {
    const firstUser = {
      _id: "653f1f77bcf86cd799439011",
      userName: "alice",
      toObject: () => ({
        _id: "653f1f77bcf86cd799439011",
        userName: "alice",
      }),
    };
    const secondUser = {
      _id: "653f1f77bcf86cd799439012",
      userName: "bob",
      toObject: () => ({
        _id: "653f1f77bcf86cd799439012",
        userName: "bob",
      }),
    };

    const exec = jest.fn().mockResolvedValue([firstUser, secondUser]);
    const select = jest.fn().mockReturnValue({ exec });
    const find = jest.fn().mockReturnValue({ select });
    const aggregate = jest
      .fn()
      .mockResolvedValue([{ _id: "653f1f77bcf86cd799439011", count: 7 }]);

    const result = await createService({
      users: { find },
      playthroughs: { aggregate },
    }).getAllUsers();

    expect(find).toHaveBeenCalledTimes(1);
    expect(aggregate).toHaveBeenCalledWith([
      { $match: { userId: { $ne: null }, gameId: { $ne: null } } },
      {
        $group: {
          _id: {
            userId: { $toString: "$userId" },
            gameId: { $toString: "$gameId" },
          },
        },
      },
      { $group: { _id: "$_id.userId", count: { $sum: 1 } } },
    ]);
    expect(result).toEqual([
      { _id: "653f1f77bcf86cd799439011", userName: "alice", gamesCount: 7 },
      { _id: "653f1f77bcf86cd799439012", userName: "bob", gamesCount: 0 },
    ]);
  });
});
