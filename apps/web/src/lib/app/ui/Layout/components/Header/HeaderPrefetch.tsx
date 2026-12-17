"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { prefetchHubCounts } from "@/src/lib/entities/game/api/game.queries";
import { prefetchPlatformOptions } from "@/src/lib/entities/platform/api/platform.queries";

export const HeaderPrefetch = () => {
  const queryClient = useQueryClient();

  useEffect(() => {
    void prefetchHubCounts(queryClient);
    void prefetchPlatformOptions(queryClient);
  }, [queryClient]);

  return null;
};
