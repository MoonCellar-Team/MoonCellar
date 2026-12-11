"use client";

import { CSSProperties, FC } from "react";
import { IGameResponse } from "@mooncellar/schemas";
import { useFavoriteGame } from "@/src/lib/features/favorites/model/useFavoriteGame";
import { GameControlButton } from "@/src/lib/shared/ui/GameControlButton";
import { SvgHeart, SvgHeartFilled } from "@/src/lib/shared/ui/svg";

const ICON_STYLE: CSSProperties = { color: "inherit" };

export const FavoriteButton: FC<{ game: IGameResponse }> = ({ game }) => {
  const { isFavorite, canToggle, tooltip, toggleFavorite } =
    useFavoriteGame(game);

  return (
    <GameControlButton
      icon={
        isFavorite ? (
          <SvgHeartFilled size="16" style={ICON_STYLE} />
        ) : (
          <SvgHeart size="16" style={ICON_STYLE} />
        )
      }
      label={isFavorite ? "Remove from favourites" : "Add to favourites"}
      tooltip={tooltip}
      tone="favorite"
      isActive={isFavorite}
      isPressed={isFavorite}
      isDisabled={!canToggle}
      onClick={toggleFavorite}
    />
  );
};
