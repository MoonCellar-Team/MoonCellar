"use client";

import { useMemo } from "react";
import { IGameResponse } from "@mooncellar/schemas";
import { useToggleFavoriteMutation } from "@/src/lib/entities/user/api/favorites.mutations";
import { useAuthStore } from "@/src/lib/shared/store/auth.store";
import { toast } from "@/src/lib/shared/utils/toast.utils";

export const useFavoriteGame = (game: IGameResponse) => {
  const profile = useAuthStore((s) => s.profile);
  const { mutate, isPending } = useToggleFavoriteMutation();

  const userId = profile?._id;
  const favorites = useMemo(() => profile?.favorites ?? [], [profile]);
  const isFavorite = favorites.includes(game._id);

  const toggleFavorite = () => {
    if (!userId || isPending) return;

    mutate(
      { userId, gameId: game._id, isFavorite },
      {
        onSuccess: () =>
          toast.success({
            title: isFavorite ? "Removed from favourites" : "Added to favourites",
            description: game.name,
          }),
      }
    );
  };

  const tooltip = !userId
    ? "You must be logged in to use favourites"
    : isFavorite
      ? "Remove from favourites"
      : "Add to favourites";

  return {
    isFavorite,
    isPending,
    canToggle: !!userId,
    tooltip,
    toggleFavorite,
  };
};
