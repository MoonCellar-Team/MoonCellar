import { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { gamesApi } from "@/src/lib/shared/api";
import {
  MIN_GAMES_FOR_INDEX,
  takeGames,
  takeHubGames,
  takeHubRecentGames,
} from "@/src/lib/shared/constants/games.const";
import {
  THEME_TOP_COUNT,
  getThemeTopGames,
} from "@/src/lib/shared/utils/genre-hub.utils";
import { toSlug } from "@/src/lib/shared/utils/slug.utils";
import { HubPage } from "@/src/lib/pages/HubPage";
import { JsonLd } from "@/src/lib/shared/ui/JsonLd";
import {
  getBreadcrumbJsonLd,
  getItemListJsonLd,
} from "@/src/lib/shared/utils/json-ld.utils";
import { IGameResponse } from "@mooncellar/schemas";

export const revalidate = 3600;

export async function generateStaticParams() {
  return [];
}

const DEFAULT_OG_IMAGE = "/images/og-default.png";

const getThemes = cache(async () =>
  gamesApi.getTotalGamesByThemeCount().then(({ data }) => data)
);

const getTheme = cache(async (slug: string) => {
  const themes = await getThemes();

  return themes.find(({ theme }) => toSlug(theme) === slug) ?? null;
});

const emptyOnError = (error: unknown) => {
  console.error("Failed to load theme hub block:", error);

  return { results: [] as IGameResponse[], total: 0 };
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const theme = await getTheme(slug).catch((error: unknown) => {
    console.error("Failed to load theme hub metadata:", error);

    return undefined;
  });

  if (theme === undefined) {
    return { title: "Games" };
  }

  if (!theme) {
    return { title: "Page not found", robots: { index: false, follow: false } };
  }

  const description = `${theme.count.toLocaleString("en-US")} ${theme.theme} games on MoonCellar — ratings from IGDB, HowLongToBeat and players, release dates and playthrough tracking.`;

  return {
    title: `${theme.theme} Games`,
    description,
    alternates: { canonical: `/games/theme/${slug}` },
    ...(theme.count < MIN_GAMES_FOR_INDEX && {
      robots: { index: false, follow: true },
    }),
    openGraph: {
      title: `${theme.theme} Games`,
      description,
      siteName: "MoonCellar",
      type: "website",
      locale: "en_US",
      images: [DEFAULT_OG_IMAGE],
    },
  };
}

const ThemeHubPage = async ({
  params,
}: {
  params: Promise<{ slug: string }>;
}) => {
  const { slug } = await params;
  const theme = await getTheme(slug);

  if (!theme) {
    notFound();
  }

  const currentYear = new Date().getFullYear();
  const selected = { themes: [theme.theme] };

  const [top, recent, all, themes] = await Promise.all([
    getThemeTopGames(theme.theme, theme.count, THEME_TOP_COUNT).catch(
      emptyOnError
    ),
    gamesApi
      .getAll({
        selected: { ...selected, types: ["Main Game"] },
        themeDepth: 1,
        sortBy: "first_release",
        sortOrder: "desc",
        years: [null, currentYear],
        take: takeHubRecentGames,
        page: 1,
      })
      .then(({ data }) => data)
      .catch(emptyOnError),
    gamesApi
      .getAll({ selected, themeDepth: 1, take: takeHubGames, page: 1 })
      .then(({ data }) => data)
      .catch(emptyOnError),
    getThemes(),
  ]);

  const breadcrumb = [
    { name: "Home", href: "/" },
    { name: "Games", href: "/games" },
    { name: theme.theme, href: `/games/theme/${slug}` },
  ];

  return (
    <>
      <JsonLd
        data={getBreadcrumbJsonLd(
          breadcrumb.map(({ name, href }) => ({ name, path: href }))
        )}
      />
      {!!all.results.length && <JsonLd data={getItemListJsonLd(all.results)} />}
      <HubPage
        title={`${theme.theme} Games`}
        intro={`${theme.count.toLocaleString("en-US")} games led by the ${theme.theme} theme in the MoonCellar catalogue, synced from IGDB. Every entry carries a playthrough log, a rating combined from IGDB, HowLongToBeat and MoonCellar players, and RetroAchievements progress where the platform supports it.`}
        stats={[
          { value: theme.count.toLocaleString("en-US"), label: "games" },
          { value: `${Math.ceil(all.total / takeGames)}`, label: "pages" },
        ]}
        breadcrumb={breadcrumb}
        topGames={top.results}
        topNote="Ranked by combined rating from IGDB, HowLongToBeat and MoonCellar players, limited to titles with enough votes to be meaningful."
        middleTitle="Recent releases"
        middleHint="Main games only — no DLC, editions or unreleased titles."
        recentGames={recent.results}
        allGames={all.results}
        allTitle="All games with the theme"
        total={all.total}
        moreHref={`/games?selectedThemes[]=${encodeURIComponent(theme.theme)}&themeDepth=1`}
        linkSections={[
          {
            label: "Themes",
            items: themes.map(({ theme: name, count }) => ({
              name,
              count,
              href: `/games/theme/${toSlug(name)}`,
              isActive: name === theme.theme,
            })),
          },
        ]}
      />
    </>
  );
};

export default ThemeHubPage;
