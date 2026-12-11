import { useGeoStore } from "@/src/lib/shared/store/geo.store";
import { useAuthStore } from "@/src/lib/shared/store/auth.store";
import { useIsAuthHydrated } from "./useIsAuthHydrated";

export type TAdultContentState = "pending" | "hidden" | "allowed";

export const useAdultContentState = (): TAdultContentState => {
  const hydrated = useIsAuthHydrated();
  const resolved = useGeoStore((s) => s.resolved);
  const blockedCountry = useGeoStore((s) => s.blockedCountry);
  const setting = useAuthStore(
    (s) => s.profile?.settings?.showAdultContent ?? false
  );
  const isAdmin = useAuthStore((s) => s.isAdmin);

  if (isAdmin) return "allowed";
  if (!hydrated || !resolved) return "pending";
  return !setting || blockedCountry ? "hidden" : "allowed";
};
