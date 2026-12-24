export function DeviceCode({ code, url }: { code: string; url?: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "var(--gap-x2)" }}>
      <span className="mc-device-code">{code}</span>
      {url && <span className="mc-caption">{url}</span>}
    </div>
  );
}
