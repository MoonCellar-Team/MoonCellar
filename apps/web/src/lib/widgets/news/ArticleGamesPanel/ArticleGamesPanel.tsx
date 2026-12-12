"use client";

import { FC } from "react";
import Image from "next/image";
import Link from "next/link";
import { IArticleGame } from "@mooncellar/schemas";
import { useHideAdult } from "@/src/lib/shared/hooks/useHideAdult";
import { Box } from "@/src/lib/shared/ui/Box";
import { Cover } from "@/src/lib/shared/ui/Cover";
import styles from "./ArticleGamesPanel.module.scss";

interface IArticleGamesPanelProps {
  games: IArticleGame[];
}

export const ArticleGamesPanel: FC<IArticleGamesPanelProps> = ({ games }) => {
  const isHideAdult = useHideAdult();

  return (
    <Box
      title="Games in this post"
      titleCount={games.length}
      isTitleStart
      contentStyle={{ padding: "var(--padding-x3)" }}
    >
      <ul className={styles.cards}>
        {games.map((game) => {
          const hidden = isHideAdult && game.isAdult;

          return (
            <li key={game._id} className={styles.card}>
              <Link
                href={`/games/${game.slug}`}
                className={styles.card__link}
                aria-label={game.name}
              >
                {game.cover && !hidden ? (
                  <Image
                    src={game.cover}
                    alt=""
                    fill
                    sizes="(max-width: 1180px) 22vw, 250px"
                  />
                ) : (
                  <Cover isWithoutText className={styles.card__placeholder} />
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </Box>
  );
};
