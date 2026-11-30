import { FC } from "react";
import Image from "next/image";
import Link from "next/link";
import { ICalendarDay, ICalendarToday } from "@/src/lib/entities/game/model";
import { MoonPhase } from "@/src/lib/shared/ui/MoonPhase";
import styles from "./CalendarTonight.module.scss";

interface ICalendarTonightProps {
  today: ICalendarToday;
  week: ICalendarDay[];
}

const getTonightNote = (count: number): string => {
  if (!count) return "Nothing arrives tonight";

  return count === 1
    ? "1 game arrives at midnight"
    : `${count} games arrive at midnight`;
};

export const CalendarTonight: FC<ICalendarTonightProps> = ({ today, week }) => (
  <div className={styles.tonight}>
    <div className={styles.head}>
      <MoonPhase phase={today.phase} size="40" />
      <div className={styles.head__text}>
        <h3 className={styles.title}>Tonight</h3>
        <p className={styles.date}>{today.label}</p>
        <p className={styles.note}>{getTonightNote(today.games.length)}</p>
      </div>
    </div>

    {!!today.games.length && (
      <ul className={styles.games}>
        {today.games.map((game) => (
          <li key={game._id}>
            <Link href={`/games/${game.slug}`} className={styles.game}>
              {game.cover && (
                <Image
                  src={game.cover}
                  alt=""
                  width={68}
                  height={92}
                  className={styles.game__cover}
                />
              )}
              <span className={styles.game__name}>{game.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    )}

    <div className={styles.week}>
      <h4 className={styles.week__title}>This week</h4>
      {week.length ? (
        <ul className={styles.week__list}>
          {week.map((day) => (
            <li key={day.dateTime}>
              <a href={`#day-${day.dateTime}`} className={styles.week__row}>
                <span className={styles.week__date}>
                  {day.day} {day.weekday}
                </span>
                <span className={styles.week__games}>
                  {day.games.map((game) => game.name).join(", ")}
                </span>
                {day.games.length > 1 && (
                  <span className={styles.week__count}>{day.games.length}</span>
                )}
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.week__empty}>No dated release in the next week.</p>
      )}
    </div>
  </div>
);
