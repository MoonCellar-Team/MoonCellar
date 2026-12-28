import { NotFoundException } from "@nestjs/common";
import mongoose from "mongoose";
import { PRESENCE_TTL_MS, PresenceService } from "./presence.service";

type MockGame = {
  _id: mongoose.Types.ObjectId;
  slug: string;
  name: string;
  cover?: string | null;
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
    findOne: (query: { slug?: string }) =>
      wrap(games.find((g) => g.slug === query.slug) ?? null),
  };
}

describe("PresenceService", () => {
  const gameA: MockGame = {
    _id: new mongoose.Types.ObjectId("65f100000000000000000001"),
    slug: "tsukihime-remake",
    name: "Tsukihime: A Piece of Blue Glass Moon",
    cover: "https://cdn.example/cover-a.png",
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
      { slug: gameA.slug, client: "MoonCellarHub" },
      t0
    );
    expect(first.nowPlaying).toEqual({
      gameId: String(gameA._id),
      gameSlug: gameA.slug,
      gameName: gameA.name,
      gameCover: gameA.cover,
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
});
