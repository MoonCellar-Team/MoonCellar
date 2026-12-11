"use client";

import { ReactNode } from "react";
import { useAdultContentState } from "@/src/lib/shared/hooks/useAdultContentState";
import { ContentUnavailable } from "../ContentUnavailable";
import { AdultGateLoading } from "./AdultGateLoading";

interface IAdultGateProps {
  isAdult: boolean;
  children: ReactNode;
}

export const AdultGate = ({ isAdult, children }: IAdultGateProps) => {
  const adultState = useAdultContentState();

  if (isAdult && adultState === "pending") return <AdultGateLoading />;
  if (isAdult && adultState === "hidden") return <ContentUnavailable />;

  return <>{children}</>;
};
