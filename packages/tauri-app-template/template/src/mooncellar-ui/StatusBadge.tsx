import type { ReactNode } from "react";

export type StatusTone = "neutral" | "positive" | "negative" | "attention" | "accent";

export function StatusBadge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: StatusTone;
}) {
  const cls = tone === "neutral" ? "mc-badge" : `mc-badge mc-badge--${tone}`;
  return <span className={cls}>{children}</span>;
}
