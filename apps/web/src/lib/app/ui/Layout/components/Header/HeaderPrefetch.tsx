"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { prefetchHubCounts } from "@/src/lib/entities/game/api/game.queries";
import { prefetchPlatformOptions } from "@/src/lib/entities/platform/api/platform.queries";

const PREFETCH_IDLE_TIMEOUT_MS = 2000;
const PREFETCH_FALLBACK_DELAY_MS = 4000;

export const HeaderPrefetch = () => {
  const queryClient = useQueryClient();

  useEffect(() => {
    const prefetch = () => {
      void prefetchHubCounts(queryClient);
      void prefetchPlatformOptions(queryClient);
    };

    if (typeof window.requestIdleCallback === "function") {
      const idleId = window.requestIdleCallback(prefetch, {
        timeout: PREFETCH_IDLE_TIMEOUT_MS,
      });

      return () => window.cancelIdleCallback(idleId);
    }

    const timeoutId = window.setTimeout(prefetch, PREFETCH_FALLBACK_DELAY_MS);

    return () => window.clearTimeout(timeoutId);
  }, [queryClient]);

  return null;
};
