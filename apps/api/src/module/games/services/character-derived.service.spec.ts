import { Types } from "mongoose";
import { CharacterDerivedService } from "./character-derived.service";

const query = (rows: unknown[]) => {
  const chain = {
    select: () => chain,
    lean: () => chain,
    cursor: () => ({
      async *[Symbol.asyncIterator]() {
        for (const row of rows) yield row;
      },
    }),
  };

  return chain;
};

const createService = ({
  characters,
  adultGameIds = [],
}: {
  characters: unknown[];
  adultGameIds?: Types.ObjectId[];
}) => {
  const charactersModel = {
    find: jest.fn(() => query(characters)),
    bulkWrite: jest.fn().mockResolvedValue({}),
  };
  const gamesModel = {
    distinct: jest.fn().mockResolvedValue(adultGameIds),
  };
  const logger = {
    setContext: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  };

  return {
    service: new CharacterDerivedService(
      charactersModel as never,
      gamesModel as never,
      logger as never
    ),
    charactersModel,
  };
};

describe("CharacterDerivedService", () => {
  it("writes only the characters whose stored fields are wrong", async () => {
    const adultGameId = new Types.ObjectId();
    const plainGameId = new Types.ObjectId();
    const { service, charactersModel } = createService({
      adultGameIds: [adultGameId],
      characters: [
        {
          _id: new Types.ObjectId(),
          name: "Alice",
          slug: "alice",
          gameIds: [plainGameId],
          isListed: true,
          isAdult: false,
        },
        {
          _id: new Types.ObjectId(),
          name: "",
          slug: "",
          gameIds: [adultGameId],
          isListed: true,
          isAdult: false,
        },
      ],
    });

    const result = await service.backfillCharacterDerivedFields();

    expect(result).toEqual({ scanned: 2, updated: 1 });
    expect(charactersModel.bulkWrite).toHaveBeenCalledTimes(1);

    const [ops] = charactersModel.bulkWrite.mock.calls[0] as [
      { updateOne: { update: { $set: unknown } } }[],
    ];

    expect(ops).toHaveLength(1);
    expect(ops[0].updateOne.update.$set).toEqual({
      isListed: false,
      isAdult: true,
    });
  });

  it("writes nothing when every stored field already matches", async () => {
    const { service, charactersModel } = createService({
      characters: [
        {
          _id: new Types.ObjectId(),
          name: "Alice",
          slug: "alice",
          gameIds: [],
          isListed: true,
          isAdult: false,
        },
      ],
    });

    const result = await service.backfillCharacterDerivedFields();

    expect(result).toEqual({ scanned: 1, updated: 0 });
    expect(charactersModel.bulkWrite).not.toHaveBeenCalled();
  });
});
