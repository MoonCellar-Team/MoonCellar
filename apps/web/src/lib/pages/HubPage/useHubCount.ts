import { useMemo } from "react";
import { useHubCountsQuery } from "@/src/lib/entities/game/api/game.queries";
import { useAdultContentState } from "@/src/lib/shared/hooks/useAdultContentState";

export type THubCountKind = "genre" | "platform" | "theme";

export interface IHubCountSource {
  kind: THubCountKind;
  value: string;
}

export const useHubCount = (
  { kind, value }: IHubCountSource,
  fallback: number
): number | undefined => {
  const state = useAdultContentState();
  const { data } = useHubCountsQuery();

  const count = useMemo(() => {
    if (!data) return undefined;

    if (kind === "genre") {
      return data.genres.find((row) => row.genre === value)?.count;
    }

    if (kind === "platform") {
      return data.platforms.find((row) => row.platform === value)?.count;
    }

    return data.themes.find((row) => row.theme === value)?.count;
  }, [data, kind, value]);

  if (state === "pending") return undefined;

  if (count !== undefined) return count;

  return state === "hidden" ? fallback : undefined;
};
