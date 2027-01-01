import { Injectable, Logger } from "@nestjs/common";
import type {
  IPresencePullProvider,
  IPresenceUserContext,
  IRawPullPresence,
} from "../presence.types";

export const STEAM_SUMMARIES_BATCH_SIZE = 100;
const STEAM_BACKOFF_MS = 60_000;
const STEAM_TIMEOUT_MS = 8_000;
const STEAM_SUMMARIES_URL =
  "https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v0002/";

interface ISteamPlayerSummary {
  steamid?: string;
  personastate?: number;
  gameid?: string;
  gameextrainfo?: string;
}

interface ISteamSummariesResponse {
  response?: {
    players?: ISteamPlayerSummary[];
  };
}

@Injectable()
export class SteamPresenceProvider implements IPresencePullProvider {
  readonly source = "steam" as const;
  private readonly logger = new Logger(SteamPresenceProvider.name);
  private backoffUntil = 0;

  isEnabled(): boolean {
    return Boolean(process.env.STEAM_API_KEY?.trim());
  }

  canPoll(user: IPresenceUserContext): boolean {
    return this.isEnabled() && user.showNowPlaying && Boolean(user.steamId);
  }

  async fetchBatch(
    users: IPresenceUserContext[]
  ): Promise<Map<string, IRawPullPresence | null>> {
    const results = new Map<string, IRawPullPresence | null>();
    const apiKey = process.env.STEAM_API_KEY?.trim();

    if (!apiKey || !users.length || Date.now() < this.backoffUntil) {
      return results;
    }

    const steamIdToUserId = new Map<string, string>();
    for (const user of users) {
      if (user.steamId && user.showNowPlaying) {
        steamIdToUserId.set(user.steamId, user.userId);
      }
    }

    const steamIds = Array.from(steamIdToUserId.keys());
    for (let i = 0; i < steamIds.length; i += STEAM_SUMMARIES_BATCH_SIZE) {
      const chunk = steamIds.slice(i, i + STEAM_SUMMARIES_BATCH_SIZE);
      const url = `${STEAM_SUMMARIES_URL}?key=${encodeURIComponent(apiKey)}&steamids=${encodeURIComponent(chunk.join(","))}`;

      try {
        const response = await fetch(url, {
          signal: AbortSignal.timeout(STEAM_TIMEOUT_MS),
        });

        if (response.status === 429 || response.status >= 500) {
          this.backoffUntil = Date.now() + STEAM_BACKOFF_MS;
          this.logger.warn(
            `Steam GetPlayerSummaries returned ${response.status}; backing off for ${STEAM_BACKOFF_MS / 1000}s`
          );
          break;
        }

        if (!response.ok) {
          this.logger.warn(
            `Steam GetPlayerSummaries returned ${response.status}`
          );
          continue;
        }

        const payload = (await response.json()) as ISteamSummariesResponse;
        const players = payload?.response?.players ?? [];
        const seen = new Set<string>();

        for (const player of players) {
          if (!player.steamid) continue;
          const userId = steamIdToUserId.get(player.steamid);
          if (!userId) continue;
          seen.add(player.steamid);

          const appId = player.gameid?.trim();
          const gameName = player.gameextrainfo?.trim();
          const isVisibleOnline = (player.personastate ?? 0) !== 0;

          if (isVisibleOnline && appId && gameName) {
            results.set(userId, {
              source: "steam",
              externalId: appId,
              gameName,
              externalUrl: `https://store.steampowered.com/app/${appId}`,
              fallbackCover: `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appId}/library_600x900.jpg`,
              fallbackBanner: `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appId}/library_hero.jpg`,
            });
          } else {
            results.set(userId, null);
          }
        }

        for (const steamId of chunk) {
          if (!seen.has(steamId)) {
            const userId = steamIdToUserId.get(steamId);
            if (userId) results.set(userId, null);
          }
        }
      } catch (error) {
        this.logger.warn(
          `Steam GetPlayerSummaries request failed: ${error instanceof Error ? error.message : String(error)}`
        );
      }
    }

    return results;
  }
}
