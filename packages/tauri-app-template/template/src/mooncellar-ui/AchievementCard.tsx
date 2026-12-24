import { Icon, type IconName } from "./Icon";
import { ProgressBar } from "./ProgressBar";

export function AchievementCard({
  title,
  description,
  status,
  unlocked,
  icon = "stars",
  progress,
}: {
  title: string;
  description: string;
  status?: string;
  unlocked: boolean;
  icon?: IconName;
  progress?: number;
}) {
  return (
    <div className={`mc-card ${unlocked ? "mc-card--unlocked" : ""}`}>
      <span className="mc-tile">
        <Icon name={icon} size={28} />
      </span>
      <div className="mc-card__body">
        <b className="mc-card__title">{title}</b>
        <p className="mc-card__desc">{description}</p>
        {progress !== undefined && (
          <div style={{ marginTop: "var(--gap-x2)" }}>
            <ProgressBar fraction={progress} />
          </div>
        )}
        {status && <div className="mc-card__status">{status}</div>}
      </div>
    </div>
  );
}
