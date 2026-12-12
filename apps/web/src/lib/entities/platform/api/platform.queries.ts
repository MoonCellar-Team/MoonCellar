import { type QueryClient, useQuery } from "@tanstack/react-query";
import { platformsAPI } from "@/src/lib/shared/api/platforms.api";
import { platformQueryKeys } from "./platform.query-keys";

const PLATFORM_OPTIONS_STALE_MS = 60 * 60 * 1000;

const platformOptionsQueryOptions = () => ({
  queryKey: platformQueryKeys.options(),
  queryFn: () => platformsAPI.getOptions().then(({ data }) => data),
  staleTime: PLATFORM_OPTIONS_STALE_MS,
});

export const usePlatformsQuery = () =>
  useQuery({
    queryKey: platformQueryKeys.list(),
    queryFn: () => platformsAPI.getAll().then(({ data }) => data),
    staleTime: Infinity,
  });

export const usePlatformOptionsQuery = (enabled = true) =>
  useQuery({ ...platformOptionsQueryOptions(), enabled });

export const prefetchPlatformOptions = (queryClient: QueryClient) =>
  queryClient.prefetchQuery({
    ...platformOptionsQueryOptions(),
    queryFn: () =>
      platformsAPI.getOptions({ isSilent: true }).then(({ data }) => data),
    retry: false,
  });
