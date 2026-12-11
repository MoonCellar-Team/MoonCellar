import { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import {
  ICharacterDetailResponse,
  ICharacterResponse,
  IGameResponse,
  stripBbcode,
} from "@mooncellar/schemas";
import { CharacterPage } from "@/src/lib/pages/CharacterPage";
import { AdultGate } from "@/src/lib/shared/ui/AdultConsent";
import { charactersApi, gamesApi } from "@/src/lib/shared/api";
import { FRONT_URL } from "@/src/lib/shared/constants";
import { JsonLd } from "@/src/lib/shared/ui/JsonLd";
import { fetchOrNull } from "@/src/lib/shared/utils/not-found.utils";
import { decodeSlug } from "@/src/lib/shared/utils/slug.utils";
import {
  getBreadcrumbJsonLd,
  getCharacterJsonLd,
  getItemListJsonLd,
} from "@/src/lib/shared/utils/json-ld.utils";

export const revalidate = 3600;

export async function generateStaticParams() {
  return [];
}

const DEFAULT_OG_IMAGE = "/images/og-default.png";
const OG_IMAGE_WIDTH = 400;
const OG_IMAGE_HEIGHT = 533;
const DESCRIPTION_LIMIT = 300;

const getCharacter = cache(async (slug: string) =>
  fetchOrNull(charactersApi.getBySlug(slug))
);

const getGames = async (
  character: ICharacterResponse | ICharacterDetailResponse
) => {
  const ids = [
    ...new Set([
      ...(character.gameIds ?? []),
      ...(character.spoilerGameIds ?? []),
    ]),
  ];

  if (!ids.length) return [];

  const { data } = await gamesApi
    .getByIds({ _ids: ids })
    .catch((error: unknown) => {
      console.error("Failed to load character games:", error);

      return { data: [] as IGameResponse[] };
    });
  const byId = new Map(data.map((game) => [game._id, game]));

  return ids.flatMap((id) => {
    const game = byId.get(id);

    return game ? [game] : [];
  });
};

const getDescription = (
  character: ICharacterResponse | ICharacterDetailResponse
) => {
  const text = character.description
    ? stripBbcode(character.description).replace(/\s+/g, " ").trim()
    : "";

  if (text) {
    return text.length > DESCRIPTION_LIMIT
      ? `${text.slice(0, DESCRIPTION_LIMIT - 1).trimEnd()}…`
      : text;
  }

  return `${character.name} on MoonCellar — the games they appear in, their roles and their story.`;
};

const getImage = (character: ICharacterResponse | ICharacterDetailResponse) =>
  character.mugShot
    ? `/img/image-proxy?url=${encodeURIComponent(character.mugShot)}`
    : DEFAULT_OG_IMAGE;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug: encodedSlug } = await params;
  const slug = decodeSlug(encodedSlug);

  let character: ICharacterDetailResponse | null;

  try {
    character = await getCharacter(slug);
  } catch (error) {
    console.error("Failed to load character metadata:", error);

    return { title: "Character" };
  }

  if (!character) {
    return { title: "Page not found", robots: { index: false, follow: false } };
  }

  const description = getDescription(character);
  const image = getImage(character);
  const path = `/characters/${character.slug}`;

  return {
    title: character.name,
    description,
    ...(character.isAdult
      ? { robots: { index: false, follow: true } }
      : {}),
    keywords: [
      character.name,
      ...(character.akas ?? []),
      "character",
      "video game characters",
      "MoonCellar",
    ],
    alternates: {
      canonical: path,
    },
    openGraph: {
      title: character.name,
      description,
      siteName: "MoonCellar",
      type: "website",
      locale: "en_US",
      url: `${FRONT_URL}${path}`,
      images: [
        {
          url: image,
          width: OG_IMAGE_WIDTH,
          height: OG_IMAGE_HEIGHT,
          alt: character.name,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: character.name,
      description,
      images: [image],
    },
  };
}

const CharacterRoute = async ({
  params,
}: {
  params: Promise<{ slug: string }>;
}) => {
  const { slug: encodedSlug } = await params;
  const slug = decodeSlug(encodedSlug);
  const character = await getCharacter(slug);

  if (!character) notFound();

  const games = await getGames(character);
  const spoilerIds = new Set(character.spoilerGameIds ?? []);
  const visibleGames = games.filter((game) => !spoilerIds.has(game._id));
  const description = getDescription(character);
  const path = `/characters/${character.slug}`;

  return (
    <AdultGate isAdult={!!character.isAdult}>
      <JsonLd
        data={getBreadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Characters", path: "/characters" },
          { name: character.name, path },
        ])}
      />
      <JsonLd data={getCharacterJsonLd(character, description)} />
      <JsonLd data={getItemListJsonLd(visibleGames)} />
      <CharacterPage character={character} games={games} />
    </AdultGate>
  );
};

export default CharacterRoute;
