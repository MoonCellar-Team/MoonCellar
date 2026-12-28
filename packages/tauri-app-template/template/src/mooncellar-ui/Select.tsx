import { useEffect, useMemo, useRef, useState } from "react";
import { Scrollbar } from "./Scrollbar";

export interface SelectOption {
  value: string;
  label: string;
  sub?: string;
}

export function Select({
  value,
  options,
  placeholder = "— Select —",
  searchPlaceholder = "Search...",
  isWithSearch,
  isWithReset = false,
  resetLabel = "Reset",
  emptyLabel = "Nothing found",
  maxHeight = 300,
  onChange,
  disabled = false,
}: {
  value: string;
  options: SelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  isWithSearch?: boolean;
  isWithReset?: boolean;
  resetLabel?: string;
  emptyLabel?: string;
  maxHeight?: number;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const [menuMaxHeight, setMenuMaxHeight] = useState(maxHeight);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const selected = value ? options.find((opt) => opt.value === value) : undefined;
  const shouldShowSearch = isWithSearch ?? options.length > 10;
  const isFieldDisabled = disabled || (!options.length && !shouldShowSearch);
  const hasHints = useMemo(() => options.some((opt) => Boolean(opt.sub)), [options]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.sub && opt.sub.toLowerCase().includes(q)),
    );
  }, [options, query]);

  const toggle = () => {
    if (isFieldDisabled) return;
    if (!open && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const footerReserve = 56;
      const searchOverhead = shouldShowSearch ? 64 : 8;
      const spaceBelow = window.innerHeight - footerReserve - rect.bottom;
      const spaceAbove = rect.top - 16;
      const shouldOpenUp = spaceBelow < Math.min(maxHeight, 240) + searchOverhead && spaceAbove > spaceBelow;
      setOpenUp(shouldOpenUp);
      const available = (shouldOpenUp ? spaceAbove : spaceBelow) - searchOverhead - 12;
      setMenuMaxHeight(Math.max(120, Math.min(maxHeight, Math.floor(available))));
    }
    setOpen((prev) => !prev);
  };

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    const menuEl = menuRef.current;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.deltaY === 0) return;
      const scrollEl = menuEl?.querySelector<HTMLElement>(".mc-scrollbar__content");
      if (!scrollEl || !scrollEl.contains(e.target as Node)) {
        e.preventDefault();
        return;
      }
      const { scrollTop, scrollHeight, clientHeight } = scrollEl;
      const canScroll = scrollHeight > clientHeight + 1;
      if (!canScroll) {
        e.preventDefault();
        return;
      }
      const atTop = e.deltaY < 0 && scrollTop <= 0;
      const atBottom = e.deltaY > 0 && scrollTop + clientHeight >= scrollHeight - 1;
      if (atTop || atBottom) {
        e.preventDefault();
      }
    };
    menuEl?.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      menuEl?.removeEventListener("wheel", onWheel);
    };
  }, [open]);

  const showReset = isWithReset && !isFieldDisabled && Boolean(selected);

  return (
    <div
      ref={rootRef}
      className={`mc-dropdown${open ? " mc-dropdown--active" : ""}${
        open && openUp ? " mc-dropdown--up" : ""
      }`}
    >
      <div className="mc-dropdown__controls">
        {showReset && (
          <button
            type="button"
            className="mc-dropdown__reset"
            onClick={(e) => {
              e.stopPropagation();
              onChange("");
              setOpen(false);
            }}
          >
            {resetLabel}
          </button>
        )}
        <span
          className={`mc-dropdown__chevron${open ? " mc-dropdown__chevron--active" : ""}${
            isFieldDisabled ? " mc-dropdown__chevron--disabled" : ""
          }`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 512 512" width="16" height="16" fill="currentColor">
            <path d="M233.4 406.6c12.5 12.5 32.8 12.5 45.3 0l192-192c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0L256 338.7 86.6 169.4c-12.5-12.5-32.8-12.5-45.3 0s-12.5 32.8 0 45.3l192 192z" />
          </svg>
        </span>
      </div>

      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        data-mc-focusable=""
        disabled={isFieldDisabled}
        className={`mc-dropdown__field${open ? " mc-dropdown__field--active" : ""}${
          selected ? " mc-dropdown__field--exists" : ""
        }${open && openUp ? " mc-dropdown__field--up" : ""}${
          showReset ? " mc-dropdown__field--with-reset" : ""
        }`}
        onClick={toggle}
      >
        <span className="mc-dropdown__value">
          {selected ? selected.label : placeholder}
        </span>
      </button>

      {open && (
        <div
          ref={menuRef}
          className={`mc-dropdown__inner${openUp ? " mc-dropdown__inner--up" : ""}`}
          role="listbox"
        >
          {!openUp && <div className="mc-dropdown__placeholder" />}
          {shouldShowSearch && (
            <div className="mc-dropdown__search">
              <input
                ref={searchRef}
                type="text"
                value={query}
                placeholder={searchPlaceholder}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          )}
          <Scrollbar
            type="absolute"
            scrollbarRight={8}
            maxHeight={menuMaxHeight}
            className="mc-dropdown__scroll"
          >
            <div className="mc-dropdown__list">
              {filtered.length === 0 ? (
                <div className="mc-dropdown__empty">{emptyLabel}</div>
              ) : (
                filtered.map((opt) => {
                  const isSelected = opt.value === value;
                  const showCheckSlot = isSelected || hasHints;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      data-mc-focusable=""
                      className={`mc-dropdown__item${
                        hasHints ? " mc-dropdown__item--with-hint" : ""
                      }`}
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                        triggerRef.current?.focus();
                      }}
                    >
                      <span className="mc-dropdown__item-label">{opt.label}</span>
                      {opt.sub && <span className="mc-dropdown__hint">{opt.sub}</span>}
                      {showCheckSlot && (
                        <span
                          className={`mc-dropdown__check${
                            isSelected ? " mc-dropdown__check--checked" : ""
                          }`}
                          style={isSelected ? undefined : { visibility: "hidden" }}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </Scrollbar>
        </div>
      )}
    </div>
  );
}
