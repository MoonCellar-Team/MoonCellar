import type { ReactNode } from "react";
import { SectionTitle } from "./SectionTitle";

export function Modal({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="mc-modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="mc-modal" onClick={(e) => e.stopPropagation()}>
        <SectionTitle>{title}</SectionTitle>
        {children}
      </div>
    </div>
  );
}
