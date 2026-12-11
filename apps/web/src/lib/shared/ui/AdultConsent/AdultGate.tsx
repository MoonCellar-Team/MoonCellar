"use client";

import { ReactNode } from "react";
import { useHideAdult } from "@/src/lib/shared/hooks/useHideAdult";
import { useAuthStore } from "@/src/lib/shared/store/auth.store";
import { ContentUnavailable } from "../ContentUnavailable";

interface IAdultGateProps {
  isAdult: boolean;
  children: ReactNode;
}

export const AdultGate = ({ isAdult, children }: IAdultGateProps) => {
  const hideAdult = useHideAdult();
  const isAdmin = useAuthStore((s) => s.isAdmin);

  if (isAdult && hideAdult && !isAdmin) return <ContentUnavailable />;

  return <>{children}</>;
};
