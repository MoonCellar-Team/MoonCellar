import { useEffect, type ReactNode } from "react";
import { Scrollbar } from "./Scrollbar";
import { SectionTitle } from "./SectionTitle";

let openModalCount = 0;
let savedPaddingRight = "";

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
  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    if (openModalCount === 0) {
      const scrollbarWidth = window.innerWidth - root.clientWidth;
      savedPaddingRight = root.style.paddingRight;
      if (scrollbarWidth > 0) {
        root.style.paddingRight = `${scrollbarWidth}px`;
      }
      root.classList.add("mc-scroll-locked");
    }
    openModalCount += 1;
    return () => {
      openModalCount = Math.max(0, openModalCount - 1);
      if (openModalCount === 0) {
        root.classList.remove("mc-scroll-locked");
        root.style.paddingRight = savedPaddingRight;
      }
    };
  }, [open]);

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
