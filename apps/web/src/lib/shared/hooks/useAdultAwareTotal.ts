import { useAdultContentState } from "./useAdultContentState";

export const useAdultAwareTotal = (
  total: number,
  data: unknown,
  seed: unknown
): number | undefined => {
  const state = useAdultContentState();

  if (state === "pending") return undefined;

  if (state === "allowed" && seed !== undefined && data === seed) {
    return undefined;
  }

  return total;
};
