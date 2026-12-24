export function Segmented({
  items,
  current,
  onChange,
  showShoulders = false,
  ariaLabel,
}: {
  items: string[];
  current: number;
  onChange: (index: number) => void;
  showShoulders?: boolean;
  ariaLabel?: string;
}) {
  return (
    <div className="mc-segmented" role="tablist" aria-label={ariaLabel}>
      {showShoulders && <span className="mc-shoulder-badge">LB</span>}
      {items.map((label, idx) => (
        <button
          key={label}
          type="button"
          role="tab"
          aria-selected={idx === current}
          aria-pressed={idx === current}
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
