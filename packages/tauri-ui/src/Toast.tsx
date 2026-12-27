import { logoIcon } from "./BrandLogo";
import { Icon, type IconName } from "./Icon";

export interface ToastItem {
  id: number;
  title: string;
  text: string;
  icon?: IconName;
}

export function ToastHost({ items }: { items: ToastItem[] }) {
  if (items.length === 0) return null;
  return (
    <div className="mc-toasts" aria-live="polite">
      {items.slice(-3).map((t) => (
        <div key={t.id} className="mc-toast" role="status">
          <span className="mc-toast__tile">
            <Icon name={t.icon ?? "bolt"} size={22} />
          </span>
          <div className="mc-toast__body">
            <b className="mc-toast__title">{t.title}</b>
            <p className="mc-toast__text">{t.text}</p>
          </div>
          <img className="mc-toast__mark" src={logoIcon} alt="" draggable={false} />
          <span className="mc-toast__bar" />
        </div>
      ))}
    </div>
  );
}
