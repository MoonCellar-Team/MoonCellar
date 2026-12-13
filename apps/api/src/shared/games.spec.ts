import { ADULT_THEME_NAME } from "@mooncellar/schemas";
import { runWithAdultConsent } from "./adult-consent";
import * as gameDerived from "./game-derived";
import { gamesFilters } from "./games";

const HAS_RA = { "retroachievements.0": { $exists: true } };
const HAS_STEAM = { "steamAchievements.total": { $gt: 0 } };

const match = (filters: Parameters<typeof gamesFilters>[0]) =>
  runWithAdultConsent(true, () => gamesFilters(filters)).$match;

describe("gamesFilters achievements", () => {
  it.each([
    ["ra", HAS_RA],
    ["steam", HAS_STEAM],
    ["both", { $and: [HAS_RA, HAS_STEAM] }],
    ["any", { $or: [HAS_RA, HAS_STEAM] }],
  ] as const)("%s", (achievements, condition) => {
    expect(match({ achievements })).toEqual({ $and: [condition] });
  });

  it("maps the deprecated toggles", () => {
    expect(match({ isOnlyWithAchievements: true })).toEqual({
      $and: [HAS_RA],
    });
    expect(
      match({ isOnlyWithAchievements: true, isOnlyWithSteamAchievements: true })
    ).toEqual({ $and: [{ $and: [HAS_RA, HAS_STEAM] }] });
  });

  it("prefers achievements over the deprecated toggles", () => {
    expect(
      match({ achievements: "steam", isOnlyWithAchievements: true })
    ).toEqual({ $and: [HAS_STEAM] });
  });

  it("adds nothing without a filter", () => {
    expect(match({})).toEqual({});
  });
});

describe("gamesFilters genres", () => {
  it("matches a genre anywhere in the list by default", () => {
    expect(match({ selected: { genres: ["Strategy"] } })).toEqual({
      $and: [{ genres: { $in: ["Strategy"] } }],
    });
  });

  it("matches only the first genre at depth 1", () => {
    expect(
      match({ selected: { genres: ["Strategy"] }, genreDepth: 1 })
    ).toEqual({
      $and: [{ "genres.0": { $in: ["Strategy"] } }],
    });
  });

  it("matches the first two genres at depth 2", () => {
    expect(
      match({ selected: { genres: ["Strategy"] }, genreDepth: 2 })
    ).toEqual({
      $and: [
        {
          $expr: {
            $gt: [
              {
                $size: {
                  $setIntersection: [
                    { $slice: [{ $ifNull: ["$genres", []] }, 2] },
                    ["Strategy"],
                  ],
                },
              },
              0,
            ],
          },
        },
      ],
    });
  });

  it("accepts a single genre as a string", () => {
    expect(match({ selected: { genres: "Strategy" }, genreDepth: 1 })).toEqual({
      $and: [{ "genres.0": { $in: ["Strategy"] } }],
    });
  });

  it("keeps the all mode without a depth", () => {
    expect(
      match({
        selected: { genres: ["Strategy", "Simulator"] },
        mode: { genres: "all" },
      })
    ).toEqual({
      $and: [{ genres: { $all: ["Strategy", "Simulator"] } }],
    });
  });
});

describe("gamesFilters themes", () => {
  it("matches a theme anywhere in the list by default", () => {
    expect(match({ selected: { themes: ["Fantasy"] } })).toEqual({
      $and: [{ themes: { $in: ["Fantasy"] } }],
    });
  });

  it("matches only the first theme at depth 1", () => {
    expect(match({ selected: { themes: ["Fantasy"] }, themeDepth: 1 })).toEqual(
      {
        $and: [{ "themes.0": { $in: ["Fantasy"] } }],
      }
    );
  });

  it("matches the first two themes at depth 2", () => {
    expect(match({ selected: { themes: ["Fantasy"] }, themeDepth: 2 })).toEqual(
      {
        $and: [
          {
            $expr: {
              $gt: [
                {
                  $size: {
                    $setIntersection: [
                      { $slice: [{ $ifNull: ["$themes", []] }, 2] },
                      ["Fantasy"],
                    ],
                  },
                },
                0,
              ],
            },
          },
        ],
      }
    );
  });

  it("keeps the all mode without a depth", () => {
    expect(
      match({
        selected: { themes: ["Fantasy", "Sci-fi"] },
        mode: { themes: "all" },
      })
    ).toEqual({
      $and: [{ themes: { $all: ["Fantasy", "Sci-fi"] } }],
    });
  });
});

describe("gamesFilters adult content", () => {
  const ADULT_FALLBACK = {
    $nor: [{ isAdult: true }, { themes: ADULT_THEME_NAME }],
  };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("falls back to the themes check while the derived fields are not stored", () => {
    expect(gamesFilters({}).$match).toEqual({ $and: [ADULT_FALLBACK] });
    expect(
      gamesFilters({ selected: { genres: ["Strategy"] } }).$match
    ).toEqual({
      $and: [{ genres: { $in: ["Strategy"] } }, ADULT_FALLBACK],
    });
  });

  it("reads the stored flag once the derived fields are ready", () => {
    jest.spyOn(gameDerived, "areGameDerivedFieldsReady").mockReturnValue(true);

    expect(gamesFilters({}).$match).toEqual({ $and: [{ isAdult: false }] });
  });
});
