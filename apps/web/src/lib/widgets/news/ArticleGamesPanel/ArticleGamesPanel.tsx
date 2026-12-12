"use client";

import { FC } from "react";
import { IGameResponse } from "@mooncellar/schemas";
import { GameCard } from "@/src/lib/widgets/game/GameCard";
import { Box } from "@/src/lib/shared/ui/Box";
import styles from "./ArticleGamesPanel.module.scss";

interface IArticleGamesPanelProps {
  games: IGameResponse[];
}

export const ArticleGamesPanel: FC<IArticleGamesPanelProps> = ({ games }) => (
  <Box
    className={styles.panel}
    title="Games in this post"
    titleCount={games.length}
    isWithScrollBar
    templateStyle={{ paddingBottom: "var(--padding-x4)" }}
    contentStyle={{ paddingBottom: 0 }}
    scrollFadeType="both"
    scrollFadeColor="var(--color-bg-secondary)"
  >
    <ul className={styles.cards}>
      {games.map((game) => (
        <li key={game._id} className={styles.card}>
          <GameCard game={game} style={{ width: "100%" }} />
        </li>
      ))}
    </ul>
  </Box>
);
