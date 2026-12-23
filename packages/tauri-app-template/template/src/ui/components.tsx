import type { ReactNode } from "react";

export type ButtonKind = "default" | "accent" | "danger" | "ghost";

export function Button({
  children,
  kind = "default",
  onClick,
  disabled,
}: {
  children: ReactNode;
  kind?: ButtonKind;
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      data-mc-focusable=""
      className={`mc-btn mc-btn--${kind}`}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="mc-section-title">{children}</h2>;
}

export function Panel({ children }: { children: ReactNode }) {
  return <section className="mc-panel">{children}</section>;
}

export function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      data-mc-focusable=""
      className={`mc-toggle ${checked ? "mc-toggle--on" : ""}`}
      onClick={() => onChange(!checked)}
    >
      <span className="mc-toggle__track">
        <span className="mc-toggle__knob" />
      </span>
      <span>{label}</span>
    </button>
  );
}

export function Segmented({
  items,
  current,
  onChange,
  showShoulders = false,
}: {
  items: string[];
  current: number;
  onChange: (index: number) => void;
  showShoulders?: boolean;
}) {
  return (
    <div className="mc-segmented" role="tablist">
      {showShoulders && <span className="mc-shoulder-badge">LB</span>}
      {items.map((label, idx) => (
        <button
          key={label}
          type="button"
          role="tab"
          aria-selected={idx === current}
          data-mc-focusable=""
          className={`mc-segmented__item ${idx === current ? "mc-segmented__item--active" : ""}`}
          onClick={() => onChange(idx)}
        >
          {label}
        </button>
      ))}
      {showShoulders && <span className="mc-shoulder-badge">RB</span>}
    </div>
  );
}

export function RangeSlider({
  label,
  value,
  min = 0,
  max = 100,
  step = 5,
  suffix = "%",
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  onChange: (next: number) => void;
}) {
  return (
    <label className="mc-range">
      <span style={{ minWidth: 160 }}>{label}</span>
      <input
        type="range"
        data-mc-focusable=""
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="mc-range__val">
        {value}
        {suffix}
      </span>
    </label>
  );
}

export function ProgressBar({ fraction }: { fraction: number }) {
  const pct = Math.max(0, Math.min(1, fraction)) * 100;
  return (
    <div className="mc-progress">
      <div className="mc-progress__fill" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function AchievementCard({
  title,
  description,
  status,
  unlocked,
  progress,
}: {
  title: string;
  description: string;
  status: string;
  unlocked: boolean;
  progress?: number;
}) {
  return (
    <div className={`mc-ach ${unlocked ? "mc-ach--unlocked" : ""}`}>
      <div className="mc-ach__tile">{unlocked ? "★" : "•"}</div>
      <div className="mc-ach__body">
        <div className="mc-ach__title">{title}</div>
        <div className="mc-caption">{description}</div>
        {progress !== undefined && <ProgressBar fraction={progress} />}
        <div className="mc-caption">{status}</div>
      </div>
    </div>
  );
}

export interface ToastItem {
  id: number;
  title: string;
  text: string;
}

export function ToastHost({ items }: { items: ToastItem[] }) {
  if (items.length === 0) return null;
  return (
    <div className="mc-toasts" aria-live="polite">
      {items.slice(-3).map((t) => (
        <div key={t.id} className="mc-toast">
          <div className="mc-toast__title">{t.title}</div>
          <div className="mc-toast__text">{t.text}</div>
        </div>
      ))}
    </div>
  );
}

export function GamepadHints({
  gamepadName,
  runtimeLabel,
}: {
  gamepadName: string | null;
  runtimeLabel: string;
}) {
  return (
    <footer className="mc-footer-bar">
      <div className="mc-hints">
        <span className="mc-hint">
          <span className="mc-kbd">D-Pad / ↑↓←→</span> Навигация
        </span>
        <span className="mc-hint">
          <span className="mc-kbd">A / Enter</span> Выбрать
        </span>
        <span className="mc-hint">
          <span className="mc-kbd">LB / RB</span> Вкладки
        </span>
      </div>
      <div>{gamepadName ? `Геймпад: ${gamepadName.slice(0, 32)}` : runtimeLabel}</div>
    </footer>
  );
}
