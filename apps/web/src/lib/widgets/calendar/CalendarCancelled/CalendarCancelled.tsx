import { FC } from "react";
import { ICalendarCancelled } from "@/src/lib/entities/game/model";
import { GameCard } from "@/src/lib/widgets/game/GameCard";
import styles from "./CalendarCancelled.module.scss";

interface ICalendarCancelledProps {
  items: ICalendarCancelled[];
}

export const CalendarCancelled: FC<ICalendarCancelledProps> = ({ items }) => {
  return (
    <ul className={styles.grid}>
      {items.map(({ game, release }) => (
        <li className={styles.card} key={game._id}>
          <GameCard game={game} />
          <span className={styles.card__name}>{game.name}</span>
          <span className={styles.card__meta}>
            <span className={styles.card__tag}>Cancelled</span>
            {release && <span className={styles.card__release}>{release}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
};
