import { MainPage, IMainPageCatalogue } from "@/src/lib/pages/Main";
import {
  FEATURED_PLATFORM_SLUGS,
  IGameResponse,
  IUpcomingReleaseGroup,
} from "@mooncellar/schemas";
import { gamesApi } from "@/src/lib/shared/api";
import { platformsAPI } from "@/src/lib/shared/api/platforms.api";
import { unstable_cache } from "next/cache";
import { toSlug } from "@/src/lib/shared/utils/slug.utils";
import { Metadata } from "next";
import {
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
const GENRE_TILE_CANDIDATES = 12;
const GENRE_TILE_GENRE_DEPTH = 2;

const EMPTY_CATALOGUE: IMainPageCatalogue = {
  gamesTotal: 0,
  genresTotal: 0,
  platformsTotal: 0,
  genres: [],
  platforms: [],
};

const getCatalogue = unstable_cache(
  async (): Promise<IMainPageCatalogue> => {
    const [{ data: platforms }, { data: genres }, { data: catalogue }] =
      await Promise.all([
        platformsAPI.getAll(),
        gamesApi.getTotalGamesByCount(),
        gamesApi.getAll({ take: 1, page: 1 }),
      ]);

    const featured = FEATURED_PLATFORM_SLUGS.map((slug) =>
      platforms.find((platform) => platform.slug === slug)
    ).filter((platform) => !!platform);

    const tiles = genres.slice(0, GENRE_TILE_COUNT);

    const platformCounts = await Promise.all(
      featured.map(async (platform) => {
        const {
          data: { total },
        } = await gamesApi.getAll({
          selected: { platforms: [platform._id] },
          take: 1,
          page: 1,
        });

        return { name: platform.name, slug: platform.slug, count: total };
      })
    );

    const usedGames = new Set<string>();
    const genreCovers: (string | null)[] = [];

    for (const { genre } of tiles) {
      const {
        data: { results },
      } = await gamesApi.getAll({
        selected: { genres: [genre] },
        take: GENRE_TILE_CANDIDATES,
        page: 1,
      });

      const candidates = results
        .map((game) => ({ game, rank: game.genres?.indexOf(genre) ?? -1 }))
        .filter(({ game, rank }) => rank >= 0 && !usedGames.has(game._id));

      const leading = candidates.filter(
        ({ rank }) => rank < GENRE_TILE_GENRE_DEPTH
      );
      const picked = leading[0] ?? candidates[0];

      if (picked) usedGames.add(picked.game._id);

      genreCovers.push(
        picked?.game.bannerImage ??
          picked?.game.artworks?.[0] ??
          picked?.game.cover ??
          null
      );
    }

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
      platforms: platformCounts.map(({ name, slug, count }) => ({
        name,
        href: `/games/platform/${slug}`,
        count,
      })),
    };
  },
  ["main-catalogue-v1"],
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
      .getUpcomingReleases()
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
