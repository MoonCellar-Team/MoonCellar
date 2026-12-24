import type { ReactNode } from "react";

export type ButtonKind = "default" | "accent" | "danger" | "ghost";

export function Button({
  children,
  kind = "default",
  wide = false,
  onClick,
  disabled,
}: {
  children: ReactNode;
  kind?: ButtonKind;
  wide?: boolean;
  onClick?: () => void;
  disabled?: boolean;
}) {
  const cls = [
    "mc-btn",
    kind !== "default" ? `mc-btn--${kind}` : "",
    wide ? "mc-btn--wide" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button type="button" data-mc-focusable="" className={cls} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}
