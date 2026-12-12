"use client";

import { FC } from "react";
import Image from "next/image";
import Link from "next/link";
import { IArticleGame } from "@mooncellar/schemas";
import { useHideAdult } from "@/src/lib/shared/hooks/useHideAdult";
import { Box } from "@/src/lib/shared/ui/Box";
import { Chip } from "@/src/lib/shared/ui/Chip";
import { Cover } from "@/src/lib/shared/ui/Cover";
import { ScoreValue } from "@/src/lib/shared/ui/ScoreValue";
import { toSlug } from "@/src/lib/shared/utils/slug.utils";
import styles from "./ArticleGamesPanel.module.scss";

interface IArticleGamesPanelProps {
  games: IArticleGame[];
}

const formatCount = new Intl.NumberFormat("en-US").format;

export const ArticleGamesPanel: FC<IArticleGamesPanelProps> = ({ games }) => {
  const isHideAdult = useHideAdult();

  return (
    <Box
      title="Games in this post"
      isTitleStart
      contentStyle={{ padding: "var(--padding-x3)" }}
    >
      <ul className={styles.cards}>
        {games.map((game) => {
          const hidden = isHideAdult && game.isAdult;
          const href = `/games/${game.slug}`;
          const sub = [game.year, game.developer].filter(Boolean).join(" · ");

          return (
            <li key={game._id} className={styles.card}>
              <Link href={href} className={styles.card__cover} tabIndex={-1}>
                {game.cover && !hidden ? (
                  <Image
                    src={game.cover}
                    alt=""
                    fill
                    sizes="var(--article-games-cover-width)"
                  />
                ) : (
                  <Cover isWithoutText className={styles.card__placeholder} />
                )}
              </Link>
              <div className={styles.card__info}>
                <Link href={href} className={styles.card__name}>
                  {game.name}
                </Link>
                {!!sub && <span className={styles.card__sub}>{sub}</span>}
                {!!game.genres?.length && (
                  <div className={styles.card__genres}>
                    {game.genres.slice(0, 2).map((genre) => (
                      <Chip key={genre} href={`/games/genre/${toSlug(genre)}`}>
                        {genre}
                      </Chip>
                    ))}
                  </div>
                )}
                {!!game.ratingsCount && (
                  <div className={styles.card__score}>
                    <ScoreValue value={game.averageRating ?? 0} />
                    <span>
                      {formatCount(game.ratingsCount)}{" "}
                      {game.ratingsCount === 1 ? "rating" : "ratings"}
                    </span>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Box>
  );
};
