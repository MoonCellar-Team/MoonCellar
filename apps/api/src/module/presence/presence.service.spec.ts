import { NotFoundException } from "@nestjs/common";
import mongoose from "mongoose";
import { PRESENCE_TTL_MS, PresenceService } from "./presence.service";
import type { IPresencePullProvider } from "./presence.types";

type MockGame = {
  _id: mongoose.Types.ObjectId;
  slug: string;
  name: string;
  cover?: string | null;
  bannerImage?: string | null;
  backgroundImage?: string | null;
  first_release?: number;
  genres?: string[];
  externalPages?: Array<{ name: string; uid: string }>;
};

function makeGameModel(games: MockGame[]) {
  const wrap = (result: MockGame | null) => ({
    select: () => ({
      lean: () => ({
        exec: async () => result,
      }),
    }),
  });

  return {
    findById: (id: string) =>
      wrap(games.find((g) => String(g._id) === String(id)) ?? null),
    findOne: (query: {
      slug?: string;
      externalPages?: { $elemMatch?: { name?: string; uid?: string } };
    }) => {
      if (query.slug) {
        return wrap(games.find((g) => g.slug === query.slug) ?? null);
      }
      const uid = query.externalPages?.$elemMatch?.uid;
      if (uid) {
        return wrap(
          games.find((g) =>
            g.externalPages?.some(
              (page) => page.name === "Steam" && page.uid === uid
            )
          ) ?? null
        );
      }
      return wrap(null);
    },
  };
}

function makeUserModel(
  users: Array<{
    _id: mongoose.Types.ObjectId;
    settings?: { showNowPlaying?: boolean };
    steam?: {
      steamId?: string;
      achievements?: Array<{
        appId: number;
        gameId: string | null;
        unlocked: number;
        total: number;
      }>;
    };
  }>
) {
  return {
    find: (query: { _id?: { $in?: string[] } }) => {
      const ids = new Set(query._id?.$in ?? []);
      const matched = users.filter((u) => ids.has(String(u._id)));
      return {
        select: () => ({
          lean: () => ({
            exec: async () => matched,
          }),
        }),
      };
    },
  };
}

describe("PresenceService", () => {
  const userId = "65f200000000000000000001";
  const gameA: MockGame = {
    _id: new mongoose.Types.ObjectId("65f100000000000000000001"),
    slug: "tsukihime-remake",
    name: "Tsukihime: A Piece of Blue Glass Moon",
    cover: "https://cdn.example/cover-a.png",
    bannerImage: "https://cdn.example/banner-a.png",
    first_release: 1629936000,
    genres: ["Visual Novel"],
    externalPages: [{ name: "Steam", uid: "1245620" }],
  };
  const gameB: MockGame = {
    _id: new mongoose.Types.ObjectId("65f100000000000000000002"),
    slug: "mahoyo",
    name: "Witch on the Holy Night",
    cover: null,
  };

  it("stores presence by slug and preserves startedAt on subsequent heartbeats", async () => {
    const service = new PresenceService(makeGameModel([gameA, gameB]) as never);
    const t0 = 1_700_000_000_000;
    const t1 = t0 + 45_000;

    const first = await service.heartbeat(
      "user-1",
      { slug: gameA.slug, client: "MoonCellarHub", details: "Chapter 2" },
      t0
    );
    expect(first.nowPlaying).toEqual({
      source: "mooncellar_hub",
      gameId: String(gameA._id),
      gameSlug: gameA.slug,
      gameName: gameA.name,
      gameCover: gameA.cover,
      gameBanner: gameA.bannerImage,
      gameReleaseYear: 2021,
      gameGenre: "Visual Novel",
      details: "Chapter 2",
      startedAt: new Date(t0).toISOString(),
      updatedAt: new Date(t0).toISOString(),
      client: "MoonCellarHub",
    });

    const second = await service.heartbeat(
      "user-1",
      { gameId: String(gameA._id), client: "MoonCellarHub" },
      t1
    );
    expect(second.nowPlaying?.startedAt).toBe(new Date(t0).toISOString());
    expect(second.nowPlaying?.updatedAt).toBe(new Date(t1).toISOString());
  });

  it("resets startedAt when switching to another game", async () => {
    const service = new PresenceService(makeGameModel([gameA, gameB]) as never);
    const t0 = 1_700_000_000_000;
    const t1 = t0 + 30_000;

    await service.heartbeat("user-1", { slug: gameA.slug }, t0);
    const switched = await service.heartbeat("user-1", { slug: gameB.slug }, t1);

    expect(switched.nowPlaying?.gameSlug).toBe(gameB.slug);
    expect(switched.nowPlaying?.startedAt).toBe(new Date(t1).toISOString());
  });

  it("expires presence after PRESENCE_TTL_MS and supports explicit clear", async () => {
    const service = new PresenceService(makeGameModel([gameA]) as never);
    const t0 = 1_700_000_000_000;

    await service.heartbeat("user-1", { slug: gameA.slug }, t0);
    expect(service.get("user-1", t0 + PRESENCE_TTL_MS - 1)).not.toBeNull();
    expect(service.get("user-1", t0 + PRESENCE_TTL_MS)).toBeNull();

    await service.heartbeat("user-1", { slug: gameA.slug }, t0);
    service.clear("user-1");
    expect(service.get("user-1", t0 + 1000)).toBeNull();
  });

  it("throws NotFoundException for an unknown game", async () => {
    const service = new PresenceService(makeGameModel([gameA]) as never);
    await expect(
      service.heartbeat("user-1", { slug: "non-existent" })
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("resolves Steam presence, prioritizes MoonCellarHub, and falls back to Steam on clear", async () => {
    const userModel = makeUserModel([
      {
        _id: new mongoose.Types.ObjectId(userId),
        settings: { showNowPlaying: true },
        steam: {
          steamId: "76561198000000001",
          achievements: [
            {
              appId: 1245620,
              gameId: String(gameA._id),
              unlocked: 28,
              total: 42,
            },
          ],
        },
      },
    ]);

    const steamProvider: IPresencePullProvider = {
      source: "steam",
      isEnabled: () => true,
      canPoll: (ctx) => ctx.showNowPlaying && Boolean(ctx.steamId),
      fetchBatch: async () =>
        new Map([
          [
            userId,
            {
              source: "steam",
              externalId: "1245620",
              gameName: "Elden Ring",
              externalUrl: "https://store.steampowered.com/app/1245620",
              fallbackCover: "https://steam/cover.jpg",
              fallbackBanner: "https://steam/hero.jpg",
            },
          ],
        ]),
    };

    const service = new PresenceService(
      makeGameModel([gameA, gameB]) as never,
      userModel as never,
      undefined,
      undefined,
      steamProvider as never
    );
    const broadcasts: Array<{ userId: string; source: string | null }> = [];
    service.setBroadcaster((id, entry) =>
      broadcasts.push({ userId: id, source: entry?.source ?? null })
    );

    const t0 = 1_700_000_000_000;
    const steamEntry = await service.resolveForUser(userId, t0);
    expect(steamEntry?.source).toBe("steam");
    expect(steamEntry?.gameId).toBe(String(gameA._id));
    expect(steamEntry?.gameBanner).toBe(gameA.bannerImage);
    expect(steamEntry?.userStats).toEqual({
      achievementsUnlocked: 28,
      achievementsTotal: 42,
    });

    await service.heartbeat(
      userId,
      { slug: gameB.slug, client: "MoonCellarHub" },
      t0 + 1000
    );
    expect(service.get(userId, t0 + 1000)?.source).toBe("mooncellar_hub");

    service.clear(userId, "mooncellar_hub", t0 + 2000);
    expect(service.get(userId, t0 + 2000)?.source).toBe("steam");
    expect(broadcasts.map((b) => b.source)).toEqual([
      "steam",
      "mooncellar_hub",
      "steam",
    ]);
  });

  it("respects showNowPlaying privacy setting", async () => {
    const userModel = makeUserModel([
      {
        _id: new mongoose.Types.ObjectId(userId),
        settings: { showNowPlaying: false },
        steam: { steamId: "76561198000000001" },
      },
    ]);
    let fetchCalls = 0;
    const steamProvider: IPresencePullProvider = {
      source: "steam",
      isEnabled: () => true,
      canPoll: (ctx) => ctx.showNowPlaying && Boolean(ctx.steamId),
      fetchBatch: async () => {
        fetchCalls += 1;
        return new Map();
      },
    };

    const service = new PresenceService(
      makeGameModel([gameA]) as never,
      userModel as never,
      undefined,
      undefined,
      steamProvider as never
    );

    const resolved = await service.resolveForUser(userId, 1_700_000_000_000);
    expect(resolved).toBeNull();
    expect(fetchCalls).toBe(0);
  });
});
