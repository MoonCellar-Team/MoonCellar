import { MainPage, IMainPageCatalogue } from "@/src/lib/pages/Main";
import {
  FEATURED_PLATFORM_SLUGS,
  IGameResponse,
  IUpcomingReleaseGroup,
} from "@mooncellar/schemas";
import { gamesApi } from "@/src/lib/shared/api";
import { platformsAPI } from "@/src/lib/shared/api/platforms.api";
import { unstable_cache } from "next/cache";
import {
  getGenreTopGames,
  getThemeTopGames,
} from "@/src/lib/shared/utils/genre-hub.utils";
import { toSlug } from "@/src/lib/shared/utils/slug.utils";
import { Metadata } from "next";
import {
  MAIN_PAGE_CALENDAR_MONTHS,
  MAIN_PAGE_DESCRIPTION,
  MAIN_PAGE_META_TITLE,
} from "@/src/lib/pages/Main/MainPage.constants";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: MAIN_PAGE_META_TITLE },
  description: MAIN_PAGE_DESCRIPTION,
  keywords: [
    "game collection",
    "games collection",
    "game library",
    "games library",
    "game tracker",
    "games tracker",
    "top rated games",
    "upcoming games",
  ],
  alternates: {
    canonical: "/",
  },
};

const GENRE_TILE_COUNT = 9;
const GENRE_TILE_CANDIDATES = 4;
const THEME_TILE_COUNT = 12;
const THEME_TILE_CANDIDATES = 4;
const PLATFORM_TILE_VOTES = 20;
const PLATFORM_TILE_CANDIDATES = 4;
const TILE_DEADLINE_MS = 20000;

const EMPTY_GAMES_PAGE = {
  data: { results: [] },
} as unknown as Awaited<ReturnType<typeof gamesApi.getAll>>;

function withDeadline<T>(
  promise: Promise<T>,
  fallback: T,
  ms: number = TILE_DEADLINE_MS
): Promise<T> {
  return Promise.race([
    promise.catch(() => fallback),
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

const EMPTY_CATALOGUE: IMainPageCatalogue = {
  gamesTotal: 0,
  genresTotal: 0,
  platformsTotal: 0,
  genres: [],
  themes: [],
  platforms: [],
};

const getCatalogue = unstable_cache(
  async (): Promise<IMainPageCatalogue> => {
    const [
      { data: platforms },
      { data: genres },
      { data: themes },
      { data: catalogue },
      { data: platformCounts },
    ] = await Promise.all([
      platformsAPI.getAll(),
      gamesApi.getTotalGamesByCount(),
      gamesApi.getTotalGamesByThemeCount(),
      gamesApi.getAll({ take: 1, page: 1 }),
      gamesApi.getTotalGamesByPlatformCount(),
    ]);

    const countsBySlug = new Map(
      (platformCounts ?? []).map(({ platform, count }) => [platform, count])
    );

    const featured = FEATURED_PLATFORM_SLUGS.map((slug) =>
      platforms.find((platform) => platform.slug === slug)
    ).filter((platform) => !!platform);

    const tiles = genres.slice(0, GENRE_TILE_COUNT);
    const themeTiles = themes.slice(0, THEME_TILE_COUNT);

    const usedGames = new Set<string>();

    const [genreResults, themeResults, platformResults] = await Promise.all([
      Promise.all(
        tiles.map(({ genre, count }) =>
          withDeadline(
            getGenreTopGames(genre, count, GENRE_TILE_CANDIDATES).then(
              ({ results }) => results
            ),
            [] as IGameResponse[]
          )
        )
      ),
      Promise.all(
        themeTiles.map(({ theme, count }) =>
          withDeadline(
            getThemeTopGames(theme, count, THEME_TILE_CANDIDATES).then(
              ({ results }) => results
            ),
            [] as IGameResponse[]
          )
        )
      ),
      Promise.all(
        featured.map(async (platform) => {
          const selected = { platforms: [platform._id] };

          const { data: top } = await withDeadline(
            gamesApi.getAll({
              selected: { ...selected, types: ["Main Game"] },
              sortBy: "rating",
              sortOrder: "desc",
              votes: PLATFORM_TILE_VOTES,
              take: PLATFORM_TILE_CANDIDATES,
              page: 1,
            }),
            EMPTY_GAMES_PAGE
          );

          return {
            platform,
            total: countsBySlug.get(platform.slug) ?? 0,
            results: top.results,
          };
        })
      ),
    ]);

    const genreCovers = genreResults.map((results) => {
      const game = results.find(({ _id }) => !usedGames.has(_id));

      if (game?._id) usedGames.add(game._id);

      return game?.bannerImage ?? game?.artworks?.[0] ?? game?.cover ?? null;
    });

    const themeCovers = themeResults.map((results) => {
      const game = results.find(({ _id }) => !usedGames.has(_id));

      if (game?._id) usedGames.add(game._id);

      return game?.bannerImage ?? game?.artworks?.[0] ?? game?.cover ?? null;
    });

    const platformTiles = platformResults.map(
      ({ platform, total, results }) => {
        const game = results.find(({ _id }) => !usedGames.has(_id));

        if (game?._id) usedGames.add(game._id);

        return {
          name: platform.name,
          slug: platform.slug,
          count: total,
          cover: game?.bannerImage ?? game?.cover ?? null,
        };
      }
    );

    return {
      gamesTotal: catalogue.total,
      genresTotal: genres.length,
      platformsTotal: platforms.length,
      genres: tiles.map(({ genre, count }, index) => ({
        name: genre,
        href: `/games/genre/${toSlug(genre)}`,
        count,
        cover: genreCovers[index],
      })),
      themes: themeTiles.map(({ theme, count }, index) => ({
        name: theme,
        href: `/games/theme/${toSlug(theme)}`,
        count,
        cover: themeCovers[index],
      })),
      platforms: platformTiles.map(({ name, slug, count, cover }) => ({
        name,
        href: `/games/platform/${slug}`,
        count,
        cover,
      })),
    };
  },
  ["main-catalogue-v10"],
  { revalidate: 3600 }
);

async function getGames(): Promise<{
  topRated: IGameResponse[];
  upcoming: IUpcomingReleaseGroup[];
  recent: IGameResponse[];
}> {
  const [topRated, upcoming, recent] = await Promise.all([
    gamesApi
      .getTopRatedRandom()
      .then((res) => res.data)
      .catch((error) => {
        console.error("Failed to load top rated games:", error);
        return [] as IGameResponse[];
      }),
    gamesApi
      .getUpcomingReleases({ months: MAIN_PAGE_CALENDAR_MONTHS })
      .then((res) => res.data)
      .catch((error) => {
        console.error("Failed to load upcoming releases:", error);
        return [] as IUpcomingReleaseGroup[];
      }),
    gamesApi
      .getRecentReleases()
      .then((res) => res.data)
      .catch((error) => {
        console.error("Failed to load recent releases:", error);
        return [] as IGameResponse[];
      }),
  ]);

  return { topRated, upcoming, recent };
}

export default async function Home() {
  const now = new Date().getTime();
  const [games, catalogue] = await Promise.all([
    getGames(),
    getCatalogue().catch((error) => {
      console.error("Failed to load the catalogue summary:", error);

      return EMPTY_CATALOGUE;
    }),
  ]);

  return <MainPage games={games} catalogue={catalogue} now={now} />;
}
