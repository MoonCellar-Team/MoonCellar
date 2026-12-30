"use client";

import { FC, useCallback, useEffect, useRef, useState } from "react";
import { IGameResponse } from "@mooncellar/schemas";
import { GameCard } from "@/src/lib/widgets/game/GameCard";
import { Box } from "@/src/lib/shared/ui/Box";
import { Button, ButtonColor } from "@/src/lib/shared/ui/Button";
import { PopoverSheet } from "@/src/lib/shared/ui/Popover/PopoverSheet";
import { SvgGames } from "@/src/lib/shared/ui/svg";
import styles from "./ArticleGamesPanel.module.scss";

interface IArticleGamesPanelProps {
  games: IGameResponse[];
}

const MOBILE_MEDIA_QUERY = "(max-width: 1180px)";

export const ArticleGamesPanel: FC<IArticleGamesPanelProps> = ({ games }) => {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const handleClose = useCallback(() => {
    setIsOpen(false);
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const media = window.matchMedia(MOBILE_MEDIA_QUERY);
    const handleChange = (event: MediaQueryListEvent) => {
      if (!event.matches) setIsOpen(false);
    };

    media.addEventListener("change", handleChange);

    return () => media.removeEventListener("change", handleChange);
  }, [isOpen]);

  return (
    <>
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

      <div className={styles.mobile}>
        <Button
          ref={triggerRef}
          type="button"
          color={ButtonColor.DEFAULT}
          className={styles.trigger}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          onClick={() => setIsOpen((prev) => !prev)}
        >
          <SvgGames size="16" style={{ color: "inherit" }} />
          <span>
            Games in article{" "}
            <span className={styles.trigger__count}>({games.length})</span>
          </span>
        </Button>

        <PopoverSheet
          isOpen={isOpen}
          anchorRef={triggerRef}
          onClose={handleClose}
          title={`Games in article (${games.length})`}
        >
          <ul className={styles.sheetCards}>
            {games.map((game) => (
              <li key={game._id} className={styles.card}>
                <GameCard game={game} style={{ width: "100%" }} />
              </li>
            ))}
          </ul>
        </PopoverSheet>
      </div>
    </>
  );
};
