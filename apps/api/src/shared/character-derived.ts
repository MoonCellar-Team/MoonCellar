import { ADULT_THEME_NAME } from "@mooncellar/schemas";
import type {
  Connection,
  FilterQuery,
  Model,
  PipelineStage,
  Types,
} from "mongoose";
import type { CharacterDocument } from "../module/games/schemas/character.schema";
import type { GameDocument } from "../module/games/schemas/game.schema";
import { readFlag, writeFlag } from "./runtime-flags";

export const CHARACTER_DERIVED_FIELDS = ["isListed", "isAdult"] as const;

const presentExpr = (field: string) => ({
  $and: [
    { $ne: [{ $ifNull: [field, null] }, null] },
    { $ne: [field, ""] },
  ],
});

export const characterListedExpr = {
  $and: [presentExpr("$name"), presentExpr("$slug")],
};

export const characterAdultExpr = (adultGameIds: Types.ObjectId[]) => ({
  $gt: [
    {
      $size: {
        $setIntersection: [
          {
            $ifNull: [
              { $cond: [{ $isArray: "$gameIds" }, "$gameIds", []] },
              [],
            ],
          },
          { $literal: adultGameIds },
        ],
      },
    },
    0,
  ],
});

export const characterDerivedStage = (
  adultGameIds: Types.ObjectId[]
): PipelineStage => ({
  $set: {
    isListed: characterListedExpr,
    isAdult: characterAdultExpr(adultGameIds),
  },
});

export const CHARACTER_DERIVED_FIELDS_MISSING: FilterQuery<CharacterDocument> =
  {
    $or: CHARACTER_DERIVED_FIELDS.map((field) => ({ [field]: { $exists: false } })),
  };

let characterDerivedFieldsReady = false;

export const areCharacterDerivedFieldsReady = () => characterDerivedFieldsReady;

export const markCharacterDerivedFieldsReady = () => {
  characterDerivedFieldsReady = true;
};

export const CHARACTER_DERIVED_READY_FLAG = "character-derived-fields";

export const readCharacterDerivedReady = (
  connection: Connection
): Promise<boolean> => readFlag(connection, CHARACTER_DERIVED_READY_FLAG);

export const persistCharacterDerivedReady = (
  connection: Connection
): Promise<void> => writeFlag(connection, CHARACTER_DERIVED_READY_FLAG);

export type TCharacterAdultKeys = ReadonlySet<string>;

export type TCharacterDerivedSource = {
  name?: unknown;
  slug?: unknown;
  gameIds?: unknown;
};

const NO_ADULT_GAMES: TCharacterAdultKeys = new Set();

export const toCharacterAdultKeys = (
  adultGameIds: Types.ObjectId[]
): TCharacterAdultKeys => new Set(adultGameIds.map((id) => id.toString()));

export const getCharacterDerivedFields = (
  { name, slug, gameIds }: TCharacterDerivedSource,
  adultKeys: TCharacterAdultKeys = NO_ADULT_GAMES
) => ({
  isListed: name != null && name !== "" && slug != null && slug !== "",
  isAdult:
    Array.isArray(gameIds) &&
    gameIds.some((gameId) => gameId != null && adultKeys.has(String(gameId))),
});

export const getAdultGameIds = async (
  games: Model<GameDocument>
): Promise<Types.ObjectId[]> =>
  (await games.distinct("_id", {
    themes: ADULT_THEME_NAME,
  })) as Types.ObjectId[];

export const refreshCharacterDerivedFields = async (
  {
    characters,
    games,
  }: {
    characters: Model<CharacterDocument>;
    games: Model<GameDocument>;
  },
  filter: FilterQuery<CharacterDocument>
): Promise<number> => {
  const adultGameIds = await getAdultGameIds(games);
  const result = await characters.updateMany(filter, [
    characterDerivedStage(adultGameIds),
  ]);

  return result.modifiedCount;
};

export const gameIsAdult = (themes: unknown): boolean =>
  Array.isArray(themes) && themes.includes(ADULT_THEME_NAME);

export const refreshCharactersForAdultChange = async (
  {
    characters,
    games,
  }: {
    characters: Model<CharacterDocument>;
    games: Model<GameDocument>;
  },
  {
    gameId,
    wasAdult,
    isAdultAfter,
  }: {
    gameId: Types.ObjectId | string | null | undefined;
    wasAdult: boolean;
    isAdultAfter: boolean;
  }
): Promise<number> => {
  if (!gameId || wasAdult === isAdultAfter) return 0;

  return refreshCharacterDerivedFields(
    { characters, games },
    { $or: [{ gameIds: gameId }, { spoilerGameIds: gameId }] }
  );
};
