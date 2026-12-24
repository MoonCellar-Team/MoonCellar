export function ToggleSwitch({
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
