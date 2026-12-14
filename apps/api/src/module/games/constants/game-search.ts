export const GAME_SEARCH_RESULT_LIMIT = 1000;
export const GAME_SEARCH_SCORE_THRESHOLD = 0.3;
export const GAME_SEARCH_FUZZY_GRAM_LIMIT = 300;
export const GAME_SEARCH_SYNC_BATCH_SIZE = 500;
export const GAME_SEARCH_ORPHANS_LIMIT = 5000;
export const GAME_SEARCH_SYNC_LOCK = "game-search-sync";
export const GAME_SEARCH_INDEX_VERSION = 1;
export const GAME_SEARCH_RECONCILE_CRON = "40 4 * * *";
export const GAME_SEARCH_RECONCILE_CRON_OPTIONS = {
  name: "game-search-reconcile",
  timeZone: "Europe/Moscow",
};
