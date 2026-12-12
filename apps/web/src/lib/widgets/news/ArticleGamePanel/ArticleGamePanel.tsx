"use client";

import { FC } from "react";
import { IGameResponse } from "@mooncellar/schemas";
import { GameWinner } from "@/src/lib/widgets/game/GameWinner";
import { Box } from "@/src/lib/shared/ui/Box";

interface IArticleGamePanelProps {
  game: IGameResponse;
}

export const ArticleGamePanel: FC<IArticleGamePanelProps> = ({ game }) => (
  <Box
    contentStyle={{
      gap: "var(--gap-x4)",
      padding: "var(--padding-x4)",
    }}
  >
    <GameWinner
      game={game}
      isCompact
      label="The game in this article"
    />
  </Box>
);
