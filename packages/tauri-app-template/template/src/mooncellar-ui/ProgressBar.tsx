export function ProgressBar({ fraction }: { fraction: number }) {
  const pct = Math.max(0, Math.min(1, fraction)) * 100;
  return (
    <div className="mc-bar">
      <span className="mc-bar__fill" style={{ width: `${pct}%` }} />
    </div>
  );
}
