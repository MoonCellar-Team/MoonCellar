"use client";

import { FC, useEffect, useRef, useState } from "react";
import classNames from "classnames";
import { IGameResponse } from "@mooncellar/schemas";
import { GameCard } from "@/src/lib/widgets/game/GameCard";
import { Box } from "@/src/lib/shared/ui/Box";
import styles from "./ArticleGamesPanel.module.scss";

interface IArticleGamesPanelProps {
  games: IGameResponse[];
}

export const ArticleGamesPanel: FC<IArticleGamesPanelProps> = ({ games }) => {
  const listRef = useRef<HTMLUListElement>(null);
  const [fade, setFade] = useState({ top: false, bottom: false });

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;

    const update = () => {
      const top = list.scrollTop > 4;
      const bottom =
        list.scrollTop + list.clientHeight < list.scrollHeight - 4;
      setFade((current) =>
        current.top === top && current.bottom === bottom
          ? current
          : { top, bottom }
      );
    };

    update();
    list.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(list);

    return () => {
      list.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [games.length]);

  return (
    <Box
      className={styles.panel}
      title="Games in this post"
      titleCount={games.length}
    >
      <ul
        ref={listRef}
        className={classNames(styles.cards, {
          [styles.cards_fadeTop]: fade.top,
          [styles.cards_fadeBottom]: fade.bottom,
        })}
      >
        {games.map((game) => (
          <li key={game._id} className={styles.card}>
            <GameCard game={game} style={{ width: "100%" }} />
          </li>
        ))}
      </ul>
    </Box>
  );
};
