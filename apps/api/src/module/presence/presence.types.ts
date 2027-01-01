import type {
  IPresenceNowPlaying,
  IPresenceSource,
  ISteamProgress,
} from "@mooncellar/schemas";

export const PRESENCE_SOURCE_PRIORITY: Record<IPresenceSource, number> = {
  mooncellar_hub: 100,
  steam: 50,
};

export interface IPresenceUserContext {
  userId: string;
  showNowPlaying: boolean;
  steamId?: string | null;
  steamAchievements?: ISteamProgress[];
}

export interface IRawPullPresence {
  source: IPresenceSource;
  externalId: string;
  gameName: string;
  externalUrl?: string;
  fallbackCover?: string | null;
  fallbackBanner?: string | null;
  details?: string;
}

export interface IPresencePullProvider {
  readonly source: IPresenceSource;
  isEnabled(): boolean;
  canPoll(user: IPresenceUserContext): boolean;
  fetchBatch(
    users: IPresenceUserContext[]
  ): Promise<Map<string, IRawPullPresence | null>>;
}

export type PresenceBroadcaster = (
  userId: string,
  nowPlaying: IPresenceNowPlaying | null
) => void;
