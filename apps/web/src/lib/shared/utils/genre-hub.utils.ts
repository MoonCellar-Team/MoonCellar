import { IGetGamesRequest } from "@mooncellar/schemas";
import { gamesApi } from "@/src/lib/shared/api";

export const LARGE_GENRE_SIZE = 5000;
export const GENRE_TOP_COUNT = 5;
export const GENRE_TOP_VOTES_LARGE = 100;
export const GENRE_TOP_VOTES_SMALL = 20;
export const THEME_TOP_COUNT = 5;

export const getGenreTopRequest = (
  genre: string,
  count: number
): Omit<IGetGamesRequest, "take" | "page"> => ({
  selected: { genres: [genre], types: ["Main Game"] },
  sortBy: "rating",
  sortOrder: "desc",
  votes:
    count >= LARGE_GENRE_SIZE ? GENRE_TOP_VOTES_LARGE : GENRE_TOP_VOTES_SMALL,
});

export const getThemeTopRequest = (
  theme: string,
  count: number
): Omit<IGetGamesRequest, "take" | "page"> => ({
  selected: { themes: [theme], types: ["Main Game"] },
  themeDepth: 1,
  sortBy: "rating",
  sortOrder: "desc",
  votes:
    count >= LARGE_GENRE_SIZE ? GENRE_TOP_VOTES_LARGE : GENRE_TOP_VOTES_SMALL,
});

const getTopGames = async (
  request: Omit<IGetGamesRequest, "take" | "page">,
  take: number
) => {
  const thresholds = [
    ...new Set([request.votes ?? 0, GENRE_TOP_VOTES_SMALL, 0]),
  ];

  let data = await gamesApi
    .getAll({ ...request, take, page: 1 })
    .then(({ data: response }) => response);

  for (const votes of thresholds.slice(1)) {
    if (data.results.length) {
      break;
    }

    data = await gamesApi
      .getAll({ ...request, votes, take, page: 1 })
      .then(({ data: response }) => response);
  }

  return data;
};

export const getGenreTopGames = async (
  genre: string,
  count: number,
  take: number
) => getTopGames(getGenreTopRequest(genre, count), take);

export const getThemeTopGames = async (
  theme: string,
  count: number,
  take: number
) => getTopGames(getThemeTopRequest(theme, count), take);
