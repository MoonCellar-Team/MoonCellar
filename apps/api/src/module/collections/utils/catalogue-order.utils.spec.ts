import {
  CATALOGUE_TIER,
  buildCatalogueSort,
  getCatalogueTier,
  getCatalogueTierStage,
} from "./catalogue-order.utils";

describe("getCatalogueTier", () => {
  it("puts a player list with more than ten likes first", () => {
    expect(getCatalogueTier({ likesCount: 11 })).toBe(CATALOGUE_TIER.featured);
    expect(getCatalogueTier({ likesCount: 250 })).toBe(CATALOGUE_TIER.featured);
  });

  it("keeps a player list at ten likes out of the first tier", () => {
    expect(getCatalogueTier({ likesCount: 10 })).toBe(CATALOGUE_TIER.rest);
    expect(getCatalogueTier({ likesCount: 0 })).toBe(CATALOGUE_TIER.rest);
    expect(getCatalogueTier({})).toBe(CATALOGUE_TIER.rest);
  });

  it("puts a MoonCellar list above every other list, whatever its likes", () => {
    expect(getCatalogueTier({ isGenerated: true })).toBe(CATALOGUE_TIER.system);
    expect(getCatalogueTier({ isGenerated: true, likesCount: 0 })).toBe(
      CATALOGUE_TIER.system
    );
    expect(getCatalogueTier({ isGenerated: true, likesCount: 40 })).toBe(
      CATALOGUE_TIER.system
    );
  });
});

describe("getCatalogueTierStage", () => {
  it("marks a list as generated only when it carries a generator", () => {
    expect(getCatalogueTierStage()).toEqual({
      $addFields: {
        catalogueTier: {
          $cond: [
            { $ne: [{ $ifNull: ["$generator.kind", null] }, null] },
            2,
            {
              $cond: [{ $gt: [{ $ifNull: ["$likesCount", 0] }, 10] }, 1, 3],
            },
          ],
        },
      },
    });
  });
});

describe("buildCatalogueSort", () => {
  it("orders by tier before anything else, in every direction", () => {
    for (const sortOrder of ["asc", "desc"] as const) {
      for (const sortBy of [
        "popular",
        "updatedAt",
        "createdAt",
        "gamesCount",
        "name",
      ] as const) {
        const sort = buildCatalogueSort({ sortBy, sortOrder, isSearch: false });

        expect(Object.keys(sort)[0]).toBe("catalogueTier");
        expect(sort.catalogueTier).toBe(1);
        expect(Object.keys(sort)[Object.keys(sort).length - 1]).toBe("_id");
      }
    }
  });

  it("applies the chosen order inside a tier", () => {
    expect(
      buildCatalogueSort({
        sortBy: "gamesCount",
        sortOrder: "desc",
        isSearch: false,
      })
    ).toEqual({ catalogueTier: 1, gamesCount: -1, _id: -1 });
    expect(
      buildCatalogueSort({
        sortBy: "name",
        sortOrder: "asc",
        isSearch: false,
      })
    ).toEqual({ catalogueTier: 1, nameNormalized: 1, _id: -1 });
  });

  it("keeps the search match first inside a tier and the newest popular list first", () => {
    expect(
      buildCatalogueSort({
        sortBy: "popular",
        sortOrder: "desc",
        isSearch: true,
      })
    ).toEqual({
      catalogueTier: 1,
      nameMatch: -1,
      popularity: -1,
      updatedAt: -1,
      _id: -1,
    });
  });

  it("ends on a unique field so paging neither repeats nor skips a list", () => {
    const sort = buildCatalogueSort({
      sortBy: "updatedAt",
      sortOrder: "asc",
      isSearch: true,
    });

    expect(sort).toEqual({
      catalogueTier: 1,
      nameMatch: -1,
      updatedAt: 1,
      _id: -1,
    });
  });
});
