"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { setAdultConsent } from "@/src/lib/shared/api/adult-consent.api";
import { useHideAdult } from "@/src/lib/shared/hooks/useHideAdult";

export const AdultConsentSync = () => {
  const hideAdult = useHideAdult();
  const queryClient = useQueryClient();

  useEffect(() => {
    setAdultConsent(!hideAdult);
  }, [hideAdult]);

  useEffect(() => {
    if (hideAdult) return;

    queryClient.invalidateQueries();
  }, [hideAdult, queryClient]);

  return null;
};
