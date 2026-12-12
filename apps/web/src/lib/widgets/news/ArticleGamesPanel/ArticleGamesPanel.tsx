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
    <Box title="Games in this post" isTitleStart>
      <ul className={styles.cards}>
        {games.map((game) => (
          <li key={game._id}>
            <Link href={`/games/${game.slug}`} className={styles.card}>
              <span className={styles.card__cover}>
                {game.cover && !(isHideAdult && game.isAdult) ? (
                  <Image src={game.cover} alt="" fill sizes="48px" />
                ) : (
                  <Cover isWithoutText className={styles.card__placeholder} />
                )}
              </span>
              <span className={styles.card__info}>
                <span className={styles.card__name}>{game.name}</span>
                {!!game.year && (
                  <span className={styles.card__year}>{game.year}</span>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Box>
  );
};
