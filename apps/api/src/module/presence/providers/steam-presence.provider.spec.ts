import {
  STEAM_SUMMARIES_BATCH_SIZE,
  SteamPresenceProvider,
} from "./steam-presence.provider";

describe("SteamPresenceProvider", () => {
  const originalKey = process.env.STEAM_API_KEY;
  const originalFetch = global.fetch;

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.STEAM_API_KEY;
    } else {
      process.env.STEAM_API_KEY = originalKey;
    }
    global.fetch = originalFetch;
  });

  it("disables itself when STEAM_API_KEY is missing", () => {
    delete process.env.STEAM_API_KEY;
    const provider = new SteamPresenceProvider();
    expect(provider.isEnabled()).toBe(false);
    expect(
      provider.canPoll({
        userId: "u1",
        showNowPlaying: true,
        steamId: "76561198000000001",
      })
    ).toBe(false);
  });

  it("batches requests by 100 steamIds and filters offline/private players", async () => {
    process.env.STEAM_API_KEY = "test-key";
    const requestedChunks: number[] = [];

    global.fetch = (async (url: string | URL | Request) => {
      const parsed = new URL(String(url));
      const ids = (parsed.searchParams.get("steamids") ?? "").split(",");
      requestedChunks.push(ids.length);

      return new Response(
        JSON.stringify({
          response: {
            players: [
              {
                steamid: ids[0],
                personastate: 1,
                gameid: "1245620",
                gameextrainfo: "Elden Ring",
              },
              ...(ids[1]
                ? [
                    {
                      steamid: ids[1],
                      personastate: 0,
                      gameid: "1245620",
                      gameextrainfo: "Elden Ring",
                    },
                  ]
                : []),
            ],
          },
        }),
        { status: 200 }
      );
    }) as typeof fetch;

    const users = Array.from({ length: STEAM_SUMMARIES_BATCH_SIZE + 5 }, (_, i) => ({
      userId: `u-${i}`,
      showNowPlaying: true,
      steamId: `7656119800000${String(i).padStart(4, "0")}`,
    }));

    const provider = new SteamPresenceProvider();
    const results = await provider.fetchBatch(users);

    expect(requestedChunks).toEqual([STEAM_SUMMARIES_BATCH_SIZE, 5]);
    expect(results.get("u-0")).toEqual({
      source: "steam",
      externalId: "1245620",
      gameName: "Elden Ring",
      externalUrl: "https://store.steampowered.com/app/1245620",
      fallbackCover:
        "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1245620/library_600x900.jpg",
      fallbackBanner:
        "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1245620/library_hero.jpg",
    });
    expect(results.get("u-1")).toBeNull();
  });

  it("backs off after HTTP 429 without throwing", async () => {
    process.env.STEAM_API_KEY = "test-key";
    let calls = 0;
    global.fetch = (async () => {
      calls += 1;
      return new Response("Too Many Requests", { status: 429 });
    }) as typeof fetch;

    const provider = new SteamPresenceProvider();
    const user = {
      userId: "u-1",
      showNowPlaying: true,
      steamId: "76561198000000001",
    };

    const first = await provider.fetchBatch([user]);
    const second = await provider.fetchBatch([user]);

    expect(first.size).toBe(0);
    expect(second.size).toBe(0);
    expect(calls).toBe(1);
  });
});
