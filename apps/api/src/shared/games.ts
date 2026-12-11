import mongoose from "mongoose";
import {
  ADULT_THEME_NAME,
  type IAchievementsFilter,
  type IGetGamesRequest,
} from "@mooncellar/schemas";
import { isAdultAllowed } from "./adult-consent";

export const ADULT_GAMES_MATCH = { themes: { $ne: ADULT_THEME_NAME } };

export const adultGamesCondition = () =>
  isAdultAllowed() ? [] : [ADULT_GAMES_MATCH];

export const adultGamesMatch = (): Record<string, unknown> =>
  isAdultAllowed() ? {} : ADULT_GAMES_MATCH;

export const withAdultMatch = <T extends Record<string, unknown>>(match: T) =>
  isAdultAllowed() ? match : { $and: [match, ADULT_GAMES_MATCH] };

const avgIgnoringNulls = (input: unknown[]) => ({
  $avg: {
    $filter: {
      input,
      as: "value",
      cond: { $ne: ["$$value", null] },
    },
  },
});

// averageRating is on a 1-10 scale, igdb.total_rating and hltb.reviewScore
// are on a 0-100 scale; normalize before combining.
export const combinedRatingExpr = avgIgnoringNulls([
  "$igdb.total_rating",
  "$hltb.reviewScore",
  { $multiply: ["$averageRating", 10] },
]);

export const combinedRatingsCountExpr = avgIgnoringNulls([
  "$igdb.total_rating_count",
  "$ratingsCount",
]);

const RATING_PRIOR_MEAN = 65;

// A weighted rating keeps a handful of votes from topping a list: with the
// prior at ten, a game with 27 votes and a 97 average beat every game with
// thousands of votes, which is how Umineko and Undertale Yellow led Visual
// Novel and Indie. A thousand votes means the score mostly follows the vote
// count and only rewards a high average among games people actually played.
const RATING_PRIOR_VOTES = 1000;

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

const startOfYear = (year: number) => new Date(year, 0, 1).getTime() / 1000;

const buildYearsFilter = (years: IGetGamesRequest["years"]) => {
  if (!years) return [];

  const [start, end] = years.length === 1 ? [years[0], years[0]] : years;

  const range: Record<string, number> = {};
  if (start !== null) range.$gte = startOfYear(+start);
  if (end !== null) range.$lt = startOfYear(+end + 1);

  return Object.keys(range).length ? [{ first_release: range }] : [];
};

const toValuesArray = (values: string[] | string | null | undefined) =>
  Array.isArray(values) ? values : values ? [values] : [];

const buildMultiSelectConditions = (
  field: string,
  selectedValues: string[] | string | null | undefined,
  excludedValues: string[] | string | null | undefined,
  matchMode: "any" | "all"
) => [
  ...(toValuesArray(selectedValues).length
    ? [
        {
          [field]:
            matchMode === "any"
              ? { $in: toValuesArray(selectedValues) }
              : { $all: toValuesArray(selectedValues) },
        },
      ]
    : []),
  ...(toValuesArray(excludedValues).length
    ? [{ [field]: { $nin: toValuesArray(excludedValues) } }]
    : []),
];

const buildAgeRatingElemMatch = (combo: string) => {
  const [organization, rating] = combo.split(" | ");
  return { ageRatings: { $elemMatch: { organization, rating } } };
};

const buildAgeRatingConditions = (
  selectedValues: string[] | string | null | undefined,
  excludedValues: string[] | string | null | undefined,
  matchMode: "any" | "all"
) => {
  const selectedCombos = toValuesArray(selectedValues);
  const excludedCombos = toValuesArray(excludedValues);

  return [
    ...(selectedCombos.length
      ? matchMode === "any"
        ? [{ $or: selectedCombos.map(buildAgeRatingElemMatch) }]
        : selectedCombos.map(buildAgeRatingElemMatch)
      : []),
    ...(excludedCombos.length
      ? [{ $nor: excludedCombos.map(buildAgeRatingElemMatch) }]
      : []),
  ];
};

const HAS_RA = { "retroachievements.0": { $exists: true } };
const HAS_STEAM = { "steamAchievements.total": { $gt: 0 } };

const ACHIEVEMENTS_MATCH: Record<
  IAchievementsFilter,
  Record<string, unknown>
> = {
  ra: HAS_RA,
  steam: HAS_STEAM,
  both: { $and: [HAS_RA, HAS_STEAM] },
  any: { $or: [HAS_RA, HAS_STEAM] },
};

export const gamesFilters = (
  filters: IGetGamesRequest,
  searchedIds?: mongoose.Types.ObjectId[]
) => {
  const {
    isOnlyWithAchievements,
    isOnlyWithSteamAchievements,
    isOnlySteam,
    achievements,
    mode,
    years,
    excluded,
    selected,
    excludeGames,
    rating,
    votes,
    genreDepth,
    themeDepth,
  } = filters;

  const depthCondition = (
    field: "genres" | "themes",
    depth: number | undefined,
    values: string[]
  ) =>
    depth !== undefined && depth > 0 && values.length
      ? depth === 1
        ? { [`${field}.0`]: { $in: values } }
        : {
            $expr: {
              $gt: [
                {
                  $size: {
                    $setIntersection: [
                      {
                        $slice: [{ $ifNull: [`$${field}`, []] }, depth],
                      },
                      values,
                    ],
                  },
                },
                0,
              ],
            },
          }
      : undefined;

  const genres = Array.isArray(selected?.genres)
    ? selected.genres
    : selected?.genres
      ? [selected.genres]
      : [];

  const themes = Array.isArray(selected?.themes)
    ? selected.themes
    : selected?.themes
      ? [selected.themes]
      : [];

  const genreDepthCondition = depthCondition("genres", genreDepth, genres);
  const themeDepthCondition = depthCondition("themes", themeDepth, themes);

  const modeFor = (field: keyof NonNullable<IGetGamesRequest["mode"]>) =>
    mode?.[field] === "all" ? "all" : "any";

  const achievementsFilter =
    achievements ??
    (isOnlyWithAchievements === true && isOnlyWithSteamAchievements === true
      ? "both"
      : isOnlyWithAchievements === true
        ? "ra"
        : isOnlyWithSteamAchievements === true
          ? "steam"
          : undefined);

  const conditions = [
    ...(achievementsFilter ? [ACHIEVEMENTS_MATCH[achievementsFilter]] : []),
    ...(isOnlySteam === true ? [{ "externalPages.name": "Steam" }] : []),
    ...(!!searchedIds
      ? [
          {
            _id: { $in: searchedIds },
          },
        ]
      : []),
    ...(!!selected?.types?.length
      ? [
          {
            type:
              modeFor("types") === "any"
                ? {
                    $in: Array.isArray(selected.types)
                      ? selected.types
                      : [selected.types],
                  }
                : {
                    $all: Array.isArray(selected.types)
                      ? selected.types
                      : [selected.types],
                  },
          },
        ]
      : []),
    ...(!!excluded?.types?.length
      ? [
          {
            type: {
              $nin: Array.isArray(excluded.types)
                ? excluded.types
                : [excluded.types],
            },
          },
        ]
      : []),
    ...buildYearsFilter(years),
    ...(!!selected?.companies?.length
      ? [
          {
            "companies.name":
              modeFor("companies") === "any"
                ? {
                    $in: Array.isArray(selected.companies)
                      ? selected.companies
                      : [selected.companies],
                  }
                : {
                    $all: Array.isArray(selected.companies)
                      ? selected.companies
                      : [selected.companies],
                  },
          },
        ]
      : []),
    ...(!!excluded?.companies?.length
      ? [
          {
            "companies.name": {
              $nin: Array.isArray(excluded.companies)
                ? excluded.companies
                : [excluded.companies],
            },
          },
        ]
      : []),
    ...(rating !== undefined
      ? [{ $expr: { $gte: [combinedRatingExpr, +rating] } }]
      : []),
    ...(votes !== undefined
      ? [{ $expr: { $gte: [combinedRatingsCountExpr, +votes] } }]
      : []),
    ...(!!selected?.keywords?.length
      ? [
          {
            keywords:
              modeFor("keywords") === "any"
                ? {
                    $in: Array.isArray(selected?.keywords)
                      ? selected?.keywords
                      : [selected?.keywords],
                  }
                : {
                    $all: Array.isArray(selected?.keywords)
                      ? selected?.keywords
                      : [selected?.keywords],
                  },
          },
        ]
      : []),
    ...(themes.length
      ? [
          themeDepthCondition ?? {
            themes:
              modeFor("themes") === "any" ? { $in: themes } : { $all: themes },
          },
        ]
      : []),
    ...(!!excluded?.themes?.length
      ? [
          {
            themes: {
              $nin: Array.isArray(excluded.themes)
                ? excluded.themes
                : [excluded.themes],
            },
          },
        ]
      : []),
    ...(!!selected?.franchises?.length
      ? [
          {
            franchises:
              modeFor("franchises") === "any"
                ? {
                    $in: Array.isArray(selected.franchises)
                      ? selected.franchises
                      : [selected.franchises],
                  }
                : {
                    $all: Array.isArray(selected.franchises)
                      ? selected.franchises
                      : [selected.franchises],
                  },
          },
        ]
      : []),
    ...(!!excluded?.franchises?.length
      ? [
          {
            franchises: {
              $nin: Array.isArray(excluded.franchises)
                ? excluded.franchises
                : [excluded.franchises],
            },
          },
        ]
      : []),
    ...(genres.length
      ? [
          genreDepthCondition ?? {
            genres:
              modeFor("genres") === "any"
                ? { $in: genres }
                : { $all: genres.map((genre) => genre) },
          },
        ]
      : []),
    ...(!!excluded?.genres?.length
      ? [
          {
            genres: {
              $nin: Array.isArray(excluded.genres)
                ? excluded.genres
                : [excluded.genres],
            },
          },
        ]
      : []),
    ...(!!selected?.platforms?.length
      ? [
          {
            platformIds:
              modeFor("platforms") === "any"
                ? {
                    $in: Array.isArray(selected.platforms)
                      ? selected.platforms.map(
                          (platform) => new mongoose.Types.ObjectId(platform)
                        )
                      : [new mongoose.Types.ObjectId(selected.platforms)],
                  }
                : {
                    $all: Array.isArray(selected.platforms)
                      ? selected.platforms.map(
                          (platform) => new mongoose.Types.ObjectId(platform)
                        )
                      : [new mongoose.Types.ObjectId(selected.platforms)],
                  },
          },
        ]
      : []),
    ...(!!excluded?.platforms?.length
      ? [
          {
            platformIds: {
              $nin: Array.isArray(excluded.platforms)
                ? excluded.platforms.map(
                    (platform) => new mongoose.Types.ObjectId(platform)
                  )
                : [new mongoose.Types.ObjectId(excluded.platforms)],
            },
          },
        ]
      : []),
    ...(!!selected?.modes?.length
      ? [
          {
            modes:
              modeFor("modes") === "any"
                ? {
                    $in: Array.isArray(selected.modes)
                      ? selected.modes
                      : [selected.modes],
                  }
                : {
                    $all: Array.isArray(selected.modes)
                      ? selected.modes
                      : [selected.modes],
                  },
          },
        ]
      : []),
    ...(!!excluded?.modes?.length
      ? [
          {
            modes: {
              $nin: Array.isArray(excluded.modes)
                ? excluded.modes
                : [excluded.modes],
            },
          },
        ]
      : []),
    ...buildMultiSelectConditions(
      "game_engines",
      selected?.game_engines,
      excluded?.game_engines,
      modeFor("game_engines")
    ),
    ...buildMultiSelectConditions(
      "player_perspectives",
      selected?.player_perspectives,
      excluded?.player_perspectives,
      modeFor("player_perspectives")
    ),
    ...buildMultiSelectConditions(
      "languages",
      selected?.languages,
      excluded?.languages,
      modeFor("languages")
    ),
    ...buildMultiSelectConditions(
      "status",
      selected?.status,
      excluded?.status,
      modeFor("status")
    ),
    ...buildAgeRatingConditions(
      selected?.ageRatings,
      excluded?.ageRatings,
      modeFor("ageRatings")
    ),
    ...(!!excludeGames?.length
      ? [
          {
            _id: {
              $nin: excludeGames.map((id) => new mongoose.Types.ObjectId(id)),
            },
          },
        ]
      : []),
    ...adultGamesCondition(),
  ];

  return {
    $match: conditions.length ? { $and: conditions } : {},
  };
};
