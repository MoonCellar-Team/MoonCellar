import { BadRequestException, NotFoundException } from "@nestjs/common";
import type { IHltbField } from "@mooncellar/schemas";
import mongoose from "mongoose";
import { GAME_DERIVED_FIELDS_STAGE } from "../../shared/game-derived";
import { HltbService } from "./services/hltb.service";
import { mapHltbEntryToField, mapRawHltbEntry } from "./utils/hltb.utils";

jest.mock("../../shared/utils", () => ({
  ...jest.requireActual("../../shared/utils"),
  sleep: jest.fn().mockResolvedValue(undefined),
}));

const GAME_ID = "507f1f77bcf86cd799439011";
const PLATFORM_ID = new mongoose.Types.ObjectId();

const buildGame = (overrides: Record<string, unknown> = {}) => ({
  _id: new mongoose.Types.ObjectId(GAME_ID),
  slug: "super-castlevania-iv",
  name: "Super Castlevania IV",
  platformIds: [PLATFORM_ID],
  release_dates: [{ year: 1991 }],
  first_release: null,
  ...overrides,
});

const buildEntry = (overrides: Record<string, unknown> = {}) => ({
  id: 6910,
  name: "Super Castlevania IV",
  type: "game",
  mainTime: 4 * 3600,
  mainExtraTime: 5 * 3600,
  completionistTime: 7 * 3600,
  platforms: ["Super Nintendo"],
  releaseYear: 1991,
  ...overrides,
});

const ownStages = (update: any): any[] =>
  update.filter((stage: any) => stage !== GAME_DERIVED_FIELDS_STAGE);

const setOf = (update: any) =>
  ownStages(update).find((stage: any) => "$set" in stage)?.$set;

const unsetOf = (update: any) =>
  ownStages(update).find((stage: any) => "$unset" in stage)?.$unset;

const buildService = (
  game: unknown,
  searchResults: unknown[],
  byId: unknown = { success: false, data: null },
  parent: unknown = null
) => {
  const updateOne = jest.fn().mockResolvedValue({ modifiedCount: 1 });
  const findOne = jest.fn().mockReturnValue({
    select: () => ({ lean: () => Promise.resolve(game) }),
  });
  const findById = jest.fn().mockReturnValue({
    select: () => ({ lean: () => Promise.resolve(parent) }),
  });
  const gamesModel = {
    findOne,
    findById,
    updateOne,
    distinct: jest.fn().mockResolvedValue([]),
  } as never;
  const platformsModel = {
    find: () => ({
      select: () => ({
        lean: () =>
          Promise.resolve([{ _id: PLATFORM_ID, name: "Super Nintendo" }]),
      }),
    }),
  } as never;
  const logger = {
    setContext: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  } as never;
  const metrics = { recordGames: jest.fn() } as never;

  const conflicts = {
    record: jest.fn(),
    register: jest.fn(),
    removeForGame: jest.fn().mockResolvedValue(0),
    setExternalData: jest.fn().mockResolvedValue(undefined),
  };
  const gamesService = { fillEmptyFields: jest.fn().mockResolvedValue([]) };
  const service = new HltbService(
    gamesModel,
    platformsModel,
    logger,
    metrics,
    conflicts as never,
    gamesService as never
  );

  const getById = jest.fn().mockResolvedValue(byId);
  const search = jest.fn().mockResolvedValue({
    success: true,
    data: searchResults,
  });

  (service as unknown as { hltbClient: unknown }).hltbClient = {
    search,
    getById,
  };

  return {
    service,
    findOne,
    findById,
    updateOne,
    getById,
    search,
    conflicts,
    gamesService,
  };
};

describe("HltbService.syncGame", () => {
  it("stores the matched times and clears the not-found marker", async () => {
    const { service, findOne, updateOne } = buildService(buildGame(), [
      buildEntry(),
    ]);

    const result = await service.syncGame({ gameId: GAME_ID });

    expect(findOne).toHaveBeenCalledWith({
      _id: new mongoose.Types.ObjectId(GAME_ID),
    });
    expect(result.status).toBe("updated");
    expect(result.slug).toBe("super-castlevania-iv");
    expect(result.hltb?.hltbId).toBe("6910");
    expect(result.hltb?.mainStory).toBe(4);

    const [filter, update] = updateOne.mock.calls[0];
    expect(filter).toEqual({ _id: new mongoose.Types.ObjectId(GAME_ID) });
    expect(setOf(update).hltb.hltbId).toBe("6910");
    expect(unsetOf(update)).toEqual({ hltbNotFoundAt: "" });
  });

  it("looks the game up by slug when no id is given", async () => {
    const { service, findOne } = buildService(buildGame(), [buildEntry()]);

    await service.syncGame({ slug: "super-castlevania-iv" });

    expect(findOne).toHaveBeenCalledWith({ slug: "super-castlevania-iv" });
  });

  it("gives an edition its original's link when nothing matches it", async () => {
    const parentId = new mongoose.Types.ObjectId();
    const { service, findById, updateOne, getById, conflicts } = buildService(
      buildGame({
        name: "Super Castlevania IV: Collector's Box",
        relatedGames: { version_parent: parentId },
      }),
      [],
      { success: true, data: buildEntry() },
      { _id: parentId, hltb: { hltbId: "6910" } }
    );

    const result = await service.syncGame({ gameId: GAME_ID });

    expect(findById).toHaveBeenCalledWith(String(parentId));
    expect(getById).toHaveBeenCalledWith(6910);
    expect(result.status).toBe("updated");
    expect(setOf(updateOne.mock.calls[0][1]).hltb.hltbId).toBe("6910");
    expect(conflicts.removeForGame).toHaveBeenCalled();
  });

  it("drops stale times when no verified match is found", async () => {
    const { service, updateOne } = buildService(
      buildGame({ hltb: { hltbId: "1", updatedAt: "2020-01-01" } }),
      [buildEntry({ name: "A Completely Different Game", releaseYear: 2015 })]
    );

    const result = await service.syncGame({ gameId: GAME_ID });

    expect(result.status).toBe("not_found");
    expect(result.hltb).toBeNull();

    const [, update] = updateOne.mock.calls[0];
    expect(setOf(update).hltbNotFoundAt).toEqual(expect.any(String));
    expect(unsetOf(update)).toEqual({ hltb: "" });
  });

  it("stores co-op and versus times for a game HLTB lists without a single-player block", async () => {
    const { service, updateOne } = buildService(
      buildGame({ name: "It Takes Two", release_dates: [{ year: 2021 }] }),
      [
        buildEntry({
          id: 80199,
          name: "It Takes Two",
          mainTime: undefined,
          mainExtraTime: undefined,
          completionistTime: undefined,
          coopTime: 51101,
          multiplayerTime: 8273,
          releaseYear: 2021,
        }),
      ]
    );

    const result = await service.syncGame({ gameId: GAME_ID });

    expect(result.status).toBe("updated");
    expect(result.hltb?.coop).toBe(14.2);
    expect(result.hltb?.multiplayer).toBe(2.3);
    expect(unsetOf(updateOne.mock.calls[0][1])).toEqual({ hltbNotFoundAt: "" });
  });

  it("sends a match without times to review with the entries that have them", async () => {
    const { service, conflicts } = buildService(
      buildGame({ name: "Titan Quest: Gold Edition", release_dates: [] }),
      [
        buildEntry({
          id: 188894,
          name: "Titan Quest: Gold Edition",
          mainTime: undefined,
          mainExtraTime: undefined,
          completionistTime: undefined,
          platforms: ["PC"],
          releaseYear: 2007,
        }),
        buildEntry({
          id: 10379,
          name: "Titan Quest",
          imageUrl: "https://howlongtobeat.com/games/10379_Titan_Quest.jpg",
          platforms: ["PC"],
          releaseYear: 2006,
        }),
      ]
    );

    const result = await service.syncGame({ gameId: GAME_ID });

    expect(result.status).toBe("not_found");
    const [[source, records]] = conflicts.record.mock.calls;
    expect(source).toBe("hltb");
    expect(
      records.map(({ externalId }: { externalId: string }) => externalId)
    ).toEqual(["10379"]);
    expect(records[0].externalData.imageUrl).toBe(
      "https://howlongtobeat.com/games/10379_Titan_Quest.jpg"
    );
    expect(records[0].candidates[0].game.slug).toBe("super-castlevania-iv");
  });

  it("rejects a malformed game id", async () => {
    const { service } = buildService(buildGame(), [buildEntry()]);

    await expect(service.syncGame({ gameId: "not-an-id" })).rejects.toThrow(
      BadRequestException
    );
  });

  it("rejects a request without a target", async () => {
    const { service } = buildService(buildGame(), [buildEntry()]);

    await expect(service.syncGame({})).rejects.toThrow(BadRequestException);
  });

  it("reports a missing game", async () => {
    const { service } = buildService(null, [buildEntry()]);

    await expect(service.syncGame({ gameId: GAME_ID })).rejects.toThrow(
      NotFoundException
    );
  });
});

describe("HltbService.syncGame with an explicit HLTB id", () => {
  it("stores the requested entry without running the matcher", async () => {
    const { service, updateOne, getById, conflicts } = buildService(
      buildGame(),
      [],
      {
        success: true,
        data: buildEntry({ id: 4242, name: "Akumajou Dracula" }),
      }
    );

    const result = await service.syncGame({ gameId: GAME_ID, hltbId: "4242" });

    expect(getById).toHaveBeenCalledWith(4242);
    expect(result.status).toBe("updated");
    expect(result.hltb?.hltbId).toBe("4242");
    expect(result.hltb?.sourceName).toBe("Akumajou Dracula");

    const [, update] = updateOne.mock.calls[0];
    expect(setOf(update).hltb.hltbId).toBe("4242");
    expect(unsetOf(update)).toEqual({ hltbNotFoundAt: "" });
    expect(conflicts.removeForGame).toHaveBeenCalledWith(
      "hltb",
      new mongoose.Types.ObjectId(GAME_ID),
      { externalIds: ["4242"] }
    );
  });

  it("leaves the stored times untouched when the id is unknown", async () => {
    const { service, updateOne } = buildService(
      buildGame({ hltb: { hltbId: "1", updatedAt: "2020-01-01" } }),
      [],
      { success: true, data: null }
    );

    await expect(
      service.syncGame({ gameId: GAME_ID, hltbId: "999999" })
    ).rejects.toThrow(NotFoundException);

    expect(updateOne).not.toHaveBeenCalled();
  });

  it("refuses an entry without completion times", async () => {
    const { service, updateOne } = buildService(buildGame(), [], {
      success: true,
      data: buildEntry({
        mainTime: undefined,
        mainExtraTime: undefined,
        completionistTime: undefined,
      }),
    });

    await expect(
      service.syncGame({ gameId: GAME_ID, hltbId: "6910" })
    ).rejects.toThrow(BadRequestException);

    expect(updateOne).not.toHaveBeenCalled();
  });

  it("refuses a non-numeric HLTB id", async () => {
    const { service, getById } = buildService(buildGame(), []);

    await expect(
      service.syncGame({ gameId: GAME_ID, hltbId: "abc" })
    ).rejects.toThrow(BadRequestException);

    expect(getById).not.toHaveBeenCalled();
  });
});

describe("HltbService.syncAllGames", () => {
  const rawEntry = (overrides: Record<string, unknown> = {}) => ({
    game_id: 6910,
    game_name: "Super Castlevania IV",
    game_alias: "",
    game_type: "game",
    game_image: "",
    comp_lvl_sp: 1,
    comp_lvl_co: 0,
    comp_lvl_mp: 0,
    comp_main: 4 * 3600,
    comp_plus: 0,
    comp_100: 0,
    comp_all: 0,
    comp_main_count: 10,
    comp_plus_count: 0,
    comp_100_count: 0,
    comp_all_count: 0,
    invested_co: 0,
    invested_mp: 0,
    invested_co_count: 0,
    invested_mp_count: 0,
    review_score: 0,
    profile_platform: "Super Nintendo",
    profile_popular: 1,
    release_world: 1991,
    ...overrides,
  });

  const serveCatalogue = (pages: unknown[][] | "failing") =>
    jest.spyOn(global, "fetch").mockImplementation(async (url, init) => {
      if (String(url).includes("/init")) {
        return new Response(
          JSON.stringify({ token: "t", hpKey: "k", hpVal: "v" })
        );
      }

      if (pages === "failing") return new Response("", { status: 500 });

      const { searchPage } = JSON.parse(String(init?.body));

      return new Response(
        JSON.stringify({
          count: pages.flat().length,
          pageTotal: pages.length,
          data: pages[searchPage - 1] ?? [],
        })
      );
    });

  const buildSync = (
    games: Record<string, unknown>[],
    staleConflictIds: string[] = []
  ) => {
    const bulkWrite = jest.fn().mockResolvedValue({});
    const locks = {
      findOneAndUpdate: jest.fn().mockResolvedValue(null),
      findOne: jest.fn().mockResolvedValue(null),
      updateOne: jest.fn().mockResolvedValue({}),
      deleteOne: jest.fn().mockResolvedValue({}),
    };
    const gamesModel = {
      db: { collection: () => locks },
      bulkWrite,
      distinct: async () =>
        games.flatMap((game) => {
          const hltbId = (game.hltb as IHltbField | undefined)?.hltbId;

          return hltbId ? [hltbId] : [];
        }),
      find: (filter: Record<string, unknown>) => ({
        select: () => ({
          lean: () =>
            filter["hltb.hltbId"]
              ? Promise.resolve(
                  games.filter(
                    (game) => (game.hltb as IHltbField | undefined)?.hltbId
                  )
                )
              : {
                  cursor: async function* () {
                    yield* games;
                  },
                },
        }),
      }),
    } as never;
    const platformsModel = {
      find: () => ({
        select: () => ({
          lean: () =>
            Promise.resolve([{ _id: PLATFORM_ID, name: "Super Nintendo" }]),
        }),
      }),
    } as never;
    const conflicts = {
      register: jest.fn(),
      refresh: jest.fn().mockResolvedValue(undefined),
      dismissUndecided: jest.fn().mockResolvedValue(0),
      findUndecidedIds: jest.fn().mockResolvedValue(staleConflictIds),
    };
    const service = new HltbService(
      gamesModel,
      platformsModel,
      {
        setContext: jest.fn(),
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        debug: jest.fn(),
      } as never,
      { recordGames: jest.fn() } as never,
      conflicts as never,
      { fillEmptyFields: jest.fn() } as never
    );

    return { service, bulkWrite, conflicts };
  };

  const ops = (bulkWrite: jest.Mock) =>
    bulkWrite.mock.calls.flatMap(([batch]) => batch);

  afterEach(() => jest.restoreAllMocks());

  it("matches every game against the downloaded catalogue", async () => {
    serveCatalogue([
      [rawEntry()],
      [
        rawEntry({
          game_id: 700001,
          game_name: "Mixtape",
          release_world: 2018,
        }),
      ],
    ]);
    const matched = buildGame();
    const unsure = buildGame({
      _id: new mongoose.Types.ObjectId(),
      name: "Mixtape",
      release_dates: [{ year: 2026 }],
    });
    const missing = buildGame({
      _id: new mongoose.Types.ObjectId(),
      name: "Nothing Like It",
    });
    const { service, bulkWrite, conflicts } = buildSync(
      [matched, unsure, missing],
      [String(missing._id), "700001"]
    );

    const result = await service.syncAllGames();

    expect(result).toMatchObject({
      status: "finished",
      catalog: 2,
      updated: 1,
      notFound: 2,
    });
    const writes = ops(bulkWrite);
    expect(writes).toHaveLength(3);
    expect(writes[0].updateOne.update.$set.hltb).toMatchObject({
      hltbId: "6910",
      mainStory: 4,
    });
    expect(writes[1].updateOne.update.$set.hltbNotFoundAt).toEqual(
      expect.any(String)
    );
    const [[, [record]]] = conflicts.refresh.mock.calls;
    expect(record.externalId).toBe("700001");
    expect(record.externalName).toBe("Mixtape");
    expect(
      record.candidates.map(({ game }: { game: { _id: unknown } }) => game._id)
    ).toEqual([unsure._id]);
    expect(conflicts.dismissUndecided).toHaveBeenCalledWith("hltb", [
      String(missing._id),
    ]);
  });

  it("offers an entry another game already holds only on an exact title that nothing contradicts", async () => {
    const clash = buildGame({
      _id: new mongoose.Types.ObjectId(),
      release_dates: [{ year: 2010 }],
    });
    const holder = buildGame({
      hltb: mapHltbEntryToField(mapRawHltbEntry(rawEntry() as never)),
    });

    serveCatalogue([[rawEntry()]]);
    const free = buildSync([clash]);
    await free.service.syncAllGames();

    serveCatalogue([[rawEntry()]]);
    const held = buildSync([holder, clash]);
    await held.service.syncAllGames();

    expect(
      free.conflicts.refresh.mock.calls[0][1].map(
        ({ externalId }: { externalId: string }) => externalId
      )
    ).toEqual(["6910"]);
    expect(held.conflicts.refresh).not.toHaveBeenCalled();
  });

  it("does not rewrite a game whose times did not change", async () => {
    serveCatalogue([[rawEntry()]]);
    const game = buildGame({
      hltb: {
        ...mapHltbEntryToField(mapRawHltbEntry(rawEntry() as never)),
        updatedAt: "2020-01-01T00:00:00.000Z",
      },
    });
    const { service, bulkWrite } = buildSync([game]);

    const result = await service.syncAllGames();

    expect(result.unchanged).toBe(1);
    expect(ops(bulkWrite)).toHaveLength(0);
  });

  it("writes nothing when the catalogue cannot be downloaded", async () => {
    serveCatalogue("failing");
    const { service, bulkWrite, conflicts } = buildSync([buildGame()]);

    await expect(service.syncAllGames()).rejects.toThrow(
      "HLTB catalogue page 1 failed"
    );
    expect(bulkWrite).not.toHaveBeenCalled();
    expect(conflicts.refresh).not.toHaveBeenCalled();
  });

  it("refreshes a stored link by its id instead of matching it again", async () => {
    serveCatalogue([[rawEntry({ comp_main: 6 * 3600 })]]);
    const linked = buildGame({
      name: "Akumajou Dracula",
      hltb: { hltbId: "6910", mainStory: 4, updatedAt: "2020-01-01" },
    });
    const absent = buildGame({
      _id: new mongoose.Types.ObjectId(),
      hltb: { hltbId: "4242", mainStory: 3, updatedAt: "2020-01-01" },
    });
    const { service, bulkWrite, conflicts } = buildSync([linked, absent]);

    const result = await service.syncAllGames();

    expect(result).toMatchObject({ updated: 1, skipped: 1 });
    const writes = ops(bulkWrite);
    expect(writes).toHaveLength(1);
    expect(writes[0].updateOne.update.$set.hltb).toMatchObject({
      hltbId: "6910",
      mainStory: 6,
    });
    expect(conflicts.dismissUndecided).toHaveBeenCalledWith("hltb", []);
  });

  it("gives an edition its original's link when nothing in the catalogue matches it", async () => {
    serveCatalogue([[rawEntry()]]);
    const original = buildGame({
      hltb: {
        ...mapHltbEntryToField(mapRawHltbEntry(rawEntry() as never)),
        updatedAt: "2020-01-01T00:00:00.000Z",
      },
    });
    const edition = buildGame({
      _id: new mongoose.Types.ObjectId(),
      name: "Akumajou Dracula Collector's Box",
      relatedGames: { version_parent: original._id },
    });
    const addon = buildGame({
      _id: new mongoose.Types.ObjectId(),
      name: "Akumajou Dracula Soundtrack",
      type: "DLC",
      relatedGames: { version_parent: original._id },
    });
    const { service, bulkWrite } = buildSync([original, edition, addon]);

    const result = await service.syncAllGames();

    expect(result).toMatchObject({ unchanged: 1, updated: 1, notFound: 1 });
    const [inherited] = ops(bulkWrite).filter(
      (op: { updateOne: { filter: { _id: unknown } } }) =>
        op.updateOne.filter._id === edition._id
    );
    expect(inherited.updateOne.update.$set.hltb.hltbId).toBe("6910");
  });
});

describe("HltbService conflict handler", () => {
  const PAGE = {
    profile_summary: "A whip-wielding vampire hunter returns.",
    profile_dev: "Konami",
    profile_pub: "Konami",
    release_world: "1991-10-31",
    profile_steam: 0,
  };
  const handlerOf = (built: ReturnType<typeof buildService>) => {
    built.service.onModuleInit();
    return (built.conflicts.register as jest.Mock).mock.calls[0][0];
  };
  const snapshot = { ...buildEntry(), id: 6910 };

  it("registers as a games conflict that may link several games", () => {
    const handler = handlerOf(buildService(buildGame(), []));

    expect(handler).toMatchObject({
      source: "hltb",
      direction: "games",
      isMultiMatch: true,
    });
  });

  it("describes the entry with the description and developers of its page", async () => {
    const built = buildService(buildGame(), [], {
      success: true,
      data: buildEntry({ raw: PAGE }),
    });
    built.findOne as jest.Mock;
    const gamesModel = (
      built.service as unknown as { gamesModel: Record<string, unknown> }
    ).gamesModel;
    gamesModel.find = () => ({ select: () => ({ lean: async () => [] }) });
    const subject = await handlerOf(built).describe("6910", snapshot);

    expect(subject.description).toContain(
      "A whip-wielding vampire hunter returns."
    );
    expect(subject.developers).toEqual(["Konami"]);
    expect(subject.released).toBe("1991-10-31");
    expect(subject.url).toBe("https://howlongtobeat.com/game/6910");
  });

  it("adds a skipped entry as a new game with its page data, once", async () => {
    const created = {
      _id: new mongoose.Types.ObjectId(),
      name: "Super Castlevania IV",
    };
    const fresh = buildService(null, [], {
      success: true,
      data: buildEntry({ raw: PAGE }),
    });
    const linked = buildService(buildGame(), []);
    const decision = {
      externalId: "6910",
      externalName: "Super Castlevania IV",
      externalData: snapshot,
      decision: "skip" as const,
      winner: null,
      winners: [],
      winnerEntryId: null,
    };

    for (const built of [fresh, linked]) {
      Object.assign(
        (built.service as unknown as { gamesModel: Record<string, unknown> })
          .gamesModel,
        { exists: async () => null }
      );
      Object.assign(built.gamesService, {
        addGame: jest.fn().mockResolvedValue(created),
      });
    }

    expect((await handlerOf(fresh).apply([decision])).get("6910")).toBe(
      created._id
    );
    expect(
      (fresh.gamesService as unknown as { addGame: jest.Mock }).addGame
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Super Castlevania IV",
        slug: "super-castlevania-iv",
        summary: "A whip-wielding vampire hunter returns.",
        companies: [expect.objectContaining({ name: "Konami" })],
        hltb: expect.objectContaining({ hltbId: "6910" }),
      }),
      true
    );

    await handlerOf(linked).apply([decision]);
    expect(
      (linked.gamesService as unknown as { addGame: jest.Mock }).addGame
    ).not.toHaveBeenCalled();
  });

  it("fills the empty fields of a matched game from the HLTB page", async () => {
    const built = buildService(buildGame(), [], {
      success: true,
      data: buildEntry({ raw: PAGE }),
    });
    const gamesModel = (
      built.service as unknown as { gamesModel: Record<string, unknown> }
    ).gamesModel;
    gamesModel.find = () => ({
      select: () => ({ lean: async () => [buildGame()] }),
    });

    const applied = await handlerOf(built).apply([
      {
        externalId: "6910",
        externalName: "Super Castlevania IV",
        externalData: snapshot,
        decision: "match",
        winner: new mongoose.Types.ObjectId(GAME_ID),
        winners: [new mongoose.Types.ObjectId(GAME_ID)],
        winnerEntryId: null,
      },
    ]);

    expect(applied.get("6910")).toEqual(new mongoose.Types.ObjectId(GAME_ID));
    expect(setOf(built.updateOne.mock.calls[0][1]).hltb.hltbId).toBe("6910");
    expect(built.gamesService.fillEmptyFields).toHaveBeenCalledWith(
      new mongoose.Types.ObjectId(GAME_ID),
      expect.objectContaining({
        summary: "A whip-wielding vampire hunter returns.",
        companies: [
          expect.objectContaining({
            name: "Konami",
            developer: true,
            publisher: true,
          }),
        ],
      })
    );
  });

  it("undoes a match: unlinks the game and clears only the fields it filled that nobody changed since", async () => {
    const summary = "A whip-wielding vampire hunter returns.";
    const companies = [{ name: "Konami", developer: true, publisher: true }];
    const built = buildService(buildGame(), [], {
      success: true,
      data: buildEntry({ raw: PAGE }),
    });
    const gamesModel = (
      built.service as unknown as { gamesModel: Record<string, unknown> }
    ).gamesModel;
    gamesModel.find = () => ({
      select: () => ({ lean: async () => [buildGame()] }),
    });
    const leanOnce = (value: unknown) =>
      built.findById.mockReturnValueOnce({
        select: () => ({ lean: () => Promise.resolve(value) }),
      });
    const handler = handlerOf(built);

    leanOnce({ summary, companies, release_dates: [{ year: 1991 }] });
    await handler.apply([
      {
        externalId: "6910",
        externalName: "Super Castlevania IV",
        externalData: snapshot,
        decision: "match",
        winner: new mongoose.Types.ObjectId(GAME_ID),
        winners: [new mongoose.Types.ObjectId(GAME_ID)],
        winnerEntryId: null,
      },
    ]);

    const [[, [stored]]] = built.conflicts.setExternalData.mock.calls;
    const changes = stored.externalData.applied;
    expect(changes).toEqual([
      { gameId: GAME_ID, hltb: null, filled: { summary, companies } },
    ]);

    built.updateOne.mockClear();
    leanOnce({
      _id: GAME_ID,
      hltb: { hltbId: "6910" },
      summary,
      companies: [{ name: "Konami (edited)" }],
    });
    leanOnce({ _id: GAME_ID, hltb: { hltbId: "999" }, summary });

    await handler.undo({
      externalId: "6910",
      externalData: { ...snapshot, applied: changes },
      winners: [],
    });
    await handler.undo({
      externalId: "6910",
      externalData: { ...snapshot, applied: changes },
      winners: [],
    });

    expect(built.updateOne).toHaveBeenCalledTimes(1);
    expect(unsetOf(built.updateOne.mock.calls[0][1])).toEqual({
      hltb: "",
      summary: "",
    });
    expect(built.conflicts.setExternalData.mock.calls[1][1]).toEqual([
      {
        externalId: "6910",
        externalData: { applied: null },
      },
    ]);
  });
});
