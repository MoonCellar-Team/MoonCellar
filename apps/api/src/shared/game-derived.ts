import { ADULT_THEME_NAME } from "@mooncellar/schemas";

const RATING_PRIOR_MEAN = 65;

const RATING_PRIOR_VOTES = 1000;

const avgIgnoringNulls = (input: unknown[]) => ({
  $avg: {
    $filter: {
      input,
      as: "value",
      cond: { $ne: ["$$value", null] },
    },
  },
});

export const combinedRatingExpr = avgIgnoringNulls([
  "$igdb.total_rating",
  "$hltb.reviewScore",
  { $multiply: ["$averageRating", 10] },
]);

export const combinedRatingsCountExpr = avgIgnoringNulls([
  "$igdb.total_rating_count",
  "$ratingsCount",
]);

export const weightedRatingExpr = {
  $let: {
    vars: {
      rating: combinedRatingExpr,
      votes: { $ifNull: [combinedRatingsCountExpr, 0] },
    },
    in: {
      $cond: [
        { $eq: ["$$rating", null] },
        null,
        {
          $divide: [
            {
              $add: [
                { $multiply: ["$$rating", "$$votes"] },
                RATING_PRIOR_MEAN * RATING_PRIOR_VOTES,
              ],
            },
            { $add: ["$$votes", RATING_PRIOR_VOTES] },
          ],
        },
      ],
    },
  },
};

export const isAdultExpr = {
  $in: [ADULT_THEME_NAME, { $ifNull: ["$themes", []] }],
};

export const GAME_DERIVED_FIELDS = [
  "combinedRating",
  "combinedRatingsCount",
  "weightedRating",
  "isAdult",
] as const;

let gameDerivedFieldsReady = false;

export const areGameDerivedFieldsReady = () => gameDerivedFieldsReady;

export const markGameDerivedFieldsReady = () => {
  gameDerivedFieldsReady = true;
};

export const STRIP_GAME_DERIVED_STAGE = { $unset: [...GAME_DERIVED_FIELDS] };

const averageIgnoringNulls = (values: (number | null | undefined)[]) => {
  const numbers = values.filter(
    (value): value is number => typeof value === "number"
  );

  return numbers.length
    ? numbers.reduce((sum, value) => sum + value, 0) / numbers.length
    : null;
};

export type TGameDerivedSource = {
  igdb?: { total_rating?: number | null; total_rating_count?: number | null } | null;
  hltb?: { reviewScore?: number | null } | null;
  averageRating?: number | null;
  ratingsCount?: number | null;
  themes?: string[] | null;
};

export const getGameDerivedFields = (source: TGameDerivedSource) => {
  const combinedRating = averageIgnoringNulls([
    source.igdb?.total_rating,
    source.hltb?.reviewScore,
    typeof source.averageRating === "number" ? source.averageRating * 10 : null,
  ]);
  const combinedRatingsCount = averageIgnoringNulls([
    source.igdb?.total_rating_count,
    source.ratingsCount,
  ]);
  const votes = combinedRatingsCount ?? 0;

  return {
    combinedRating,
    combinedRatingsCount,
    weightedRating:
      combinedRating === null
        ? null
        : (combinedRating * votes + RATING_PRIOR_MEAN * RATING_PRIOR_VOTES) /
          (votes + RATING_PRIOR_VOTES),
    isAdult: (source.themes ?? []).includes(ADULT_THEME_NAME),
  };
};

export const withGameDerivedFields = (update: {
  $set?: Record<string, unknown>;
  $unset?: Record<string, unknown>;
}) => [
  ...(update.$set ? [{ $set: update.$set }] : []),
  ...(update.$unset ? [{ $unset: update.$unset }] : []),
  GAME_DERIVED_FIELDS_STAGE,
];

export const GAME_DERIVED_FIELDS_STAGE = {
  $set: {
    combinedRating: combinedRatingExpr,
    combinedRatingsCount: combinedRatingsCountExpr,
    weightedRating: weightedRatingExpr,
    isAdult: isAdultExpr,
  },
};

export const GAME_DERIVED_FIELDS_MISSING = {
  $or: GAME_DERIVED_FIELDS.map((field) => ({ [field]: { $exists: false } })),
};

export const GAME_DERIVED_FIELDS_MISMATCHED = {
  $expr: {
    $or: [
      { $ne: ["$combinedRating", combinedRatingExpr] },
      { $ne: ["$combinedRatingsCount", combinedRatingsCountExpr] },
      { $ne: ["$weightedRating", weightedRatingExpr] },
      { $ne: [{ $ifNull: ["$isAdult", false] }, isAdultExpr] },
    ],
  },
};
