import type { ReactNode } from "react";

export function Box({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`mc-box ${className}`.trim()}>{children}</section>;
}
