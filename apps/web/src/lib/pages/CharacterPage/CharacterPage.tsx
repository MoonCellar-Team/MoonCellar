"use client";

import { FC, useState } from "react";
import { ICharacterResponse, IGameResponse } from "@mooncellar/schemas";
import { BGImage } from "@/src/lib/shared/ui/BGImage";
import { Box } from "@/src/lib/shared/ui/Box";
import { Breadcrumbs } from "@/src/lib/shared/ui/Breadcrumbs";
import { EmptyState } from "@/src/lib/shared/ui/EmptyState";
import { SectionTitle } from "@/src/lib/shared/ui/SectionTitle";
import { SpoilerButton } from "@/src/lib/shared/ui/SpoilerButton";
import { CharacterProfile } from "@/src/lib/entities/character/ui/CharacterProfile";
import { FavoriteCharacterButton } from "@/src/lib/features/favorites/ui/FavoriteCharacterButton";
import { GamesCards } from "@/src/lib/widgets/game/GamesCards";
import { getCharacterHref } from "@/src/lib/shared/utils/links.utils";
import styles from "./CharacterPage.module.scss";

interface ICharacterPageProps {
  character: ICharacterResponse;
  games: IGameResponse[];
}

export const CharacterPage: FC<ICharacterPageProps> = ({
  character,
  games,
}) => {
  const [showSpoilers, setShowSpoilers] = useState(false);
  const spoilerIds = new Set(character.spoilerGameIds ?? []);
  const spoilerGames = games.filter((game) => spoilerIds.has(game._id));
  const regularGames = games.filter((game) => !spoilerIds.has(game._id));
  const visibleGames = showSpoilers ? games : regularGames;
  const hiddenCount = showSpoilers ? 0 : spoilerGames.length;

  return (
    <>
      <BGImage game={visibleGames[0]} />
      <div className={styles.page}>
        <Box contentStyle={{ gap: "var(--gap-x5)" }}>
          <Breadcrumbs
            items={[
              { name: "Home", href: "/" },
              { name: "Games", href: "/games" },
              {
                name: character.name,
                href: getCharacterHref(character.slug),
              },
            ]}
          />
          <CharacterProfile
            character={character}
            variant="page"
            as="h1"
            action={<FavoriteCharacterButton character={character} />}
          />
        </Box>

        <Box contentStyle={{ gap: "var(--gap-x4)" }}>
          <SectionTitle
            as="h2"
            count={visibleGames.length}
            action={
              !!spoilerGames.length ? (
                <SpoilerButton onClick={() => setShowSpoilers((prev) => !prev)}>
                  {showSpoilers ? "Hide spoiler games" : "Show spoiler games"}
                </SpoilerButton>
              ) : undefined
            }
          >
            Appears in
          </SectionTitle>

          {!!hiddenCount && (
            <p className={styles.page__note}>
              {hiddenCount === 1
                ? "One game is hidden because it spoils this character's story."
                : `${hiddenCount} games are hidden because they spoil this character's story.`}
            </p>
          )}

          {visibleGames.length ? (
            <GamesCards games={visibleGames} isWithoutScroll />
          ) : (
            <EmptyState
              variant="inline"
              title={
                games.length ? "Every appearance is a spoiler" : "No games yet"
              }
              description={
                games.length
                  ? "Use “Show spoiler games” above to see them."
                  : "This character is not linked to a game in the catalogue yet."
              }
            />
          )}
        </Box>
      </div>
    </>
  );
};
