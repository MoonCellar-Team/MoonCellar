import mongoose, { type PipelineStage } from "mongoose";

export const SIMILAR_GAMES_LIMIT = 12;

export const SIMILAR_GAMES_SCORE_FIELD = "_similarScore";

export const SIMILAR_GAMES_MAX_TIME_MS = 1500;

export const SIMILAR_GAMES_CACHE_TTL_MS = 60 * 60 * 1000;

export const SIMILAR_GAMES_TIMEOUT_CACHE_TTL_MS = 2 * 60 * 1000;

export const SIMILAR_GAMES_MAX_CONCURRENT = 2;

export const SIMILAR_GAMES_CACHE_LIMIT = 5000;

export const SIMILAR_GAMES_CANDIDATE_LIMIT = 1500;

export const SIMILAR_GAMES_WEIGHTS = {
  keywords: 6,
  genres: 4,
  themes: 2,
  platforms: 1,
} as const;

export interface ISimilarGamesSource {
  _id?: mongoose.Types.ObjectId;
  keywords?: string[] | null;
  genres?: string[] | null;
  themes?: string[] | null;
  platformIds?: Array<mongoose.Types.ObjectId | string> | null;
}

const uniqueStrings = (values?: string[] | null) => [
  ...new Set((values ?? []).filter((value) => !!value)),
];

const uniqueObjectIds = (
  values?: Array<mongoose.Types.ObjectId | string> | null
) => {
  const ids = new Map<string, mongoose.Types.ObjectId>();

  (values ?? []).forEach((value) => {
    if (!value) return;

    const id = new mongoose.Types.ObjectId(String(value));
    ids.set(String(id), id);
  });

  return [...ids.values()];
};

export const getSimilarGamesTerms = (source: ISimilarGamesSource) => ({
  keywords: uniqueStrings(source.keywords),
  genres: uniqueStrings(source.genres),
  themes: uniqueStrings(source.themes),
  platforms: uniqueObjectIds(source.platformIds),
});

const similarityScorePart = (
  field: string,
  values: unknown[],
  weight: number
) => ({
  $multiply: [
    weight,
    {
      $size: {
        $setIntersection: [{ $ifNull: [`$${field}`, []] }, values],
      },
    },
  ],
});

export const buildSimilarGamesMatch = (
  source: ISimilarGamesSource
): Record<string, unknown> | undefined => {
  const terms = getSimilarGamesTerms(source);

  const match: Record<string, unknown> = {};

  if (terms.keywords.length && terms.genres.length) {
    match.keywords = { $in: terms.keywords };
    match.genres = { $in: terms.genres };
  } else if (terms.keywords.length) {
    match.keywords = { $in: terms.keywords };
  } else if (terms.genres.length && terms.themes.length) {
    match.genres = { $in: terms.genres };
    match.themes = { $in: terms.themes };
  } else if (terms.genres.length) {
    match.genres = { $in: terms.genres };
  } else if (terms.themes.length) {
    match.themes = { $in: terms.themes };
  } else if (terms.platforms.length) {
    match.platformIds = { $in: terms.platforms };
  } else {
    return undefined;
  }

  if (source._id) {
    match._id = { $ne: new mongoose.Types.ObjectId(String(source._id)) };
  }

  return match;
};

export const buildSimilarGamesScoreStage = (
  source: ISimilarGamesSource
): PipelineStage | undefined => {
  const terms = getSimilarGamesTerms(source);

  const scoreParts: Record<string, unknown>[] = [];

  if (terms.keywords.length) {
    scoreParts.push(
      similarityScorePart(
        "keywords",
        terms.keywords,
        SIMILAR_GAMES_WEIGHTS.keywords
      )
    );
  }
  if (terms.genres.length) {
    scoreParts.push(
      similarityScorePart("genres", terms.genres, SIMILAR_GAMES_WEIGHTS.genres)
    );
  }
  if (terms.themes.length) {
    scoreParts.push(
      similarityScorePart("themes", terms.themes, SIMILAR_GAMES_WEIGHTS.themes)
    );
  }
  if (terms.platforms.length) {
    scoreParts.push(
      similarityScorePart(
        "platformIds",
        terms.platforms,
        SIMILAR_GAMES_WEIGHTS.platforms
      )
    );
  }

  if (!scoreParts.length) return undefined;

  return {
    $addFields: {
      [SIMILAR_GAMES_SCORE_FIELD]: { $add: scoreParts },
    },
  } as PipelineStage;
};

export const buildSimilarGamesPipeline = (
  source: ISimilarGamesSource
): PipelineStage[] => {
  const match = buildSimilarGamesMatch(source);
  const scoreStage = buildSimilarGamesScoreStage(source);

  if (!match || !scoreStage) return [];

  return [
    { $match: match },
    { $limit: SIMILAR_GAMES_CANDIDATE_LIMIT },
    {
      $project: {
        _id: 1,
        keywords: 1,
        genres: 1,
        themes: 1,
        platformIds: 1,
        "igdb.total_rating_count": 1,
      },
    },
    scoreStage,
    {
      $sort: {
        [SIMILAR_GAMES_SCORE_FIELD]: -1,
        "igdb.total_rating_count": -1,
        _id: 1,
      },
    },
    { $limit: SIMILAR_GAMES_LIMIT },
    { $project: { _id: 1 } },
  ] as PipelineStage[];
};
