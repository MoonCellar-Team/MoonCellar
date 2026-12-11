import mongoose from "mongoose";
import {
  SIMILAR_GAMES_LIMIT,
  SIMILAR_GAMES_SCORE_FIELD,
  SIMILAR_GAMES_WEIGHTS,
  buildSimilarGamesPipeline,
  buildSimilarGamesMatch,
  buildSimilarGamesScoreStage,
  getSimilarGamesTerms,
} from "./similar-games.utils";

const objectId = () => new mongoose.Types.ObjectId();

describe("getSimilarGamesTerms", () => {
  it("drops empty values and duplicates", () => {
    expect(
      getSimilarGamesTerms({
        _id: objectId(),
        keywords: ["Fantasy", "Fantasy", ""],
        genres: ["RPG"],
        themes: [],
        platformIds: [],
      })
    ).toEqual({
      keywords: ["Fantasy"],
      genres: ["RPG"],
      themes: [],
      platforms: [],
    });
  });

  it("converts platform ids to ObjectIds without duplicates", () => {
    const platformId = objectId();

    const terms = getSimilarGamesTerms({
      _id: objectId(),
      platformIds: [platformId, String(platformId), objectId()],
    });

    expect(terms.platforms).toHaveLength(2);
    terms.platforms.forEach((id) => expect(id).toBeInstanceOf(mongoose.Types.ObjectId));
  });
});

describe("buildSimilarGamesPipeline", () => {
  it("builds nothing for a game without keywords, genres, themes or platforms", () => {
    expect(buildSimilarGamesPipeline({ _id: objectId() })).toEqual([]);
  });

  it("matches the text dimensions and never the game itself", () => {
    const gameId = objectId();
    const [match] = buildSimilarGamesPipeline({
      _id: gameId,
      keywords: ["Fantasy"],
      genres: ["RPG"],
      themes: ["Fantasy"],
      platformIds: [objectId()],
    }) as any[];

    expect(match.$match._id.$ne.toString()).toBe(String(gameId));
    expect(match.$match.$or).toEqual([
      { keywords: { $in: ["Fantasy"] } },
      { genres: { $in: ["RPG"] } },
      { themes: { $in: ["Fantasy"] } },
    ]);
  });

  it("falls back to platforms for a game with no keywords, genres or themes", () => {
    const platformId = objectId();
    const [match] = buildSimilarGamesPipeline({
      _id: objectId(),
      platformIds: [platformId],
    }) as any[];

    expect(match.$match.$or).toEqual([{ platformIds: { $in: [platformId] } }]);
  });

  it("projects only the scoring fields before sorting", () => {
    const [, project, score] = buildSimilarGamesPipeline({
      _id: objectId(),
      keywords: ["Fantasy"],
      platformIds: [objectId()],
    }) as any[];

    expect(project.$project).toEqual({
      _id: 1,
      keywords: 1,
      genres: 1,
      themes: 1,
      platformIds: 1,
      "igdb.total_rating_count": 1,
    });
    expect(score.$addFields[SIMILAR_GAMES_SCORE_FIELD].$add).toHaveLength(2);
  });

  it("leaves out a dimension the game has no values for", () => {
    const [, , score] = buildSimilarGamesPipeline({
      _id: objectId(),
      keywords: ["Fantasy"],
    }) as any[];

    expect(score.$addFields[SIMILAR_GAMES_SCORE_FIELD].$add).toHaveLength(1);
  });

  it("weights keywords over genres over themes over platforms", () => {
    const [, , score] = buildSimilarGamesPipeline({
      _id: objectId(),
      keywords: ["Fantasy"],
      genres: ["RPG"],
      themes: ["Fantasy"],
      platformIds: [objectId()],
    }) as any[];

    const weights = score.$addFields[SIMILAR_GAMES_SCORE_FIELD].$add.map(
      (part: any) => part.$multiply[0]
    );

    expect(weights).toEqual([
      SIMILAR_GAMES_WEIGHTS.keywords,
      SIMILAR_GAMES_WEIGHTS.genres,
      SIMILAR_GAMES_WEIGHTS.themes,
      SIMILAR_GAMES_WEIGHTS.platforms,
    ]);
    expect(
      SIMILAR_GAMES_WEIGHTS.keywords > SIMILAR_GAMES_WEIGHTS.genres
    ).toBe(true);
    expect(SIMILAR_GAMES_WEIGHTS.genres > SIMILAR_GAMES_WEIGHTS.themes).toBe(
      true
    );
    expect(SIMILAR_GAMES_WEIGHTS.themes > SIMILAR_GAMES_WEIGHTS.platforms).toBe(
      true
    );
  });

  it("returns at most twelve games, most similar first, and only their ids", () => {
    const pipeline = buildSimilarGamesPipeline({
      _id: objectId(),
      keywords: ["Fantasy"],
    }) as any[];

    expect(pipeline[pipeline.length - 1]).toEqual({ $project: { _id: 1 } });
    expect(pipeline[pipeline.length - 2]).toEqual({
      $limit: SIMILAR_GAMES_LIMIT,
    });
    expect(pipeline[pipeline.length - 3].$sort).toEqual({
      [SIMILAR_GAMES_SCORE_FIELD]: -1,
      "igdb.total_rating_count": -1,
      _id: 1,
    });
  });
});

describe("buildSimilarGamesMatch", () => {
  it("matches any shared tag and excludes the source game", () => {
    const source = {
      _id: objectId(),
      keywords: ["Fantasy"],
      genres: ["RPG"],
      themes: ["Fantasy"],
      platformIds: [objectId()],
    };

    expect(buildSimilarGamesMatch(source)).toEqual({
      _id: { $ne: source._id },
      $or: [
        { keywords: { $in: ["Fantasy"] } },
        { genres: { $in: ["RPG"] } },
        { themes: { $in: ["Fantasy"] } },
      ],
    });
  });

  it("omits the self-exclusion when the source is the filtered catalogue", () => {
    expect(buildSimilarGamesMatch({ keywords: ["Fantasy"] })).toEqual({
      $or: [{ keywords: { $in: ["Fantasy"] } }],
    });
  });

  it("returns nothing for a game with no tags to match on", () => {
    expect(buildSimilarGamesMatch({ _id: objectId() })).toBeUndefined();
  });
});

describe("buildSimilarGamesScoreStage", () => {
  it("adds one weighted count per scoring dimension", () => {
    const stage = buildSimilarGamesScoreStage({
      _id: objectId(),
      keywords: ["Fantasy"],
      genres: ["RPG"],
      themes: ["Fantasy"],
      platformIds: [objectId()],
    }) as any;

    const weights = stage.$addFields[SIMILAR_GAMES_SCORE_FIELD].$add.map(
      (part: any) => part.$multiply[0]
    );

    expect(weights).toEqual([
      SIMILAR_GAMES_WEIGHTS.keywords,
      SIMILAR_GAMES_WEIGHTS.genres,
      SIMILAR_GAMES_WEIGHTS.themes,
      SIMILAR_GAMES_WEIGHTS.platforms,
    ]);
  });

  it("returns nothing when there is nothing to score", () => {
    expect(buildSimilarGamesScoreStage({ _id: objectId() })).toBeUndefined();
  });
});
