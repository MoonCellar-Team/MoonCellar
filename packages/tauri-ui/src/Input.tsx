export function Input({
  value,
  placeholder,
  readOnly = false,
  onChange,
}: {
  value: string;
  placeholder?: string;
  readOnly?: boolean;
  onChange?: (next: string) => void;
}) {
  return (
    <input
      type="text"
      data-mc-focusable=""
      className="mc-input"
      value={value}
      placeholder={placeholder}
      readOnly={readOnly}
      onChange={(e) => onChange?.(e.target.value)}
    />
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
      <span className="mc-range__label">{label}</span>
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
