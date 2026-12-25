import type { ReactNode } from "react";
import { Scrollbar } from "./Scrollbar";
import { SectionTitle } from "./SectionTitle";

export function Modal({
  open,
  title,
  onClose,
  size = "default",
  footer,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  size?: "default" | "wide";
  footer?: ReactNode;
  children: ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="mc-modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div
        className={`mc-modal${size === "wide" ? " mc-modal--wide" : ""}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mc-modal__header">
          <SectionTitle>{title}</SectionTitle>
        </div>
        <Scrollbar className="mc-modal__scroll" contentClassName="mc-modal__body">
          {children}
        </Scrollbar>
        {footer && <div className="mc-modal__footer">{footer}</div>}
      </div>
    </div>
  );
}
