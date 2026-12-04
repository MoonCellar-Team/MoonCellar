import { FC } from "react";
import { ICalendarDay } from "@/src/lib/entities/game/model";
import { getMoonPhase } from "@/src/lib/shared/utils/moon.utils";
import { MoonPhase } from "@/src/lib/shared/ui/MoonPhase";
import { GameCard } from "@/src/lib/widgets/game/GameCard";
import styles from "./CalendarDay.module.scss";

const DAY_MS = 86_400_000;

const getDateLabel = (dateTime: string): string =>
  new Date(dateTime).toLocaleDateString("en-US", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

const getCountNote = (count: number): string =>
  count === 1 ? "1 release" : `${count} releases`;

interface ICalendarDayProps {
  days: ICalendarDay[];
  selected: string;
  onSelectDay: (dateTime: string) => void;
}

export const CalendarDay: FC<ICalendarDayProps> = ({
  days,
  selected,
  onSelectDay,
}) => {
  const selectedDay = days.find((day) => day.dateTime === selected);
  const nextDay = days.find((day) => day.dateTime > selected);

  return (
    <div className={styles.day}>
      {days.map((day) => (
        <section
          key={day.dateTime}
          id={`day-${day.dateTime}`}
          className={styles.panel}
          hidden={day.dateTime !== selected}
        >
          <div className={styles.head}>
            <MoonPhase phase={day.phase} size="32" />
            <div className={styles.head__text}>
              <p className={styles.date}>{getDateLabel(day.dateTime)}</p>
              <p className={styles.note}>{getCountNote(day.games.length)}</p>
            </div>
          </div>
          <div className={styles.games}>
            {day.games.map((game) => (
              <div className={styles.card} key={game._id}>
                <GameCard game={game} />
                <span className={styles.card__name}>{game.name}</span>
              </div>
            ))}
          </div>
        </section>
      ))}

      {!selectedDay && (
        <section className={styles.panel}>
          <div className={styles.head}>
            <MoonPhase
              phase={getMoonPhase(new Date(selected).getTime() + DAY_MS / 2)}
              size="32"
            />
            <div className={styles.head__text}>
              <p className={styles.date}>{getDateLabel(selected)}</p>
              <p className={styles.note}>No releases</p>
            </div>
          </div>
          <p className={styles.empty}>No releases on this day.</p>
          {nextDay && (
            <button
              type="button"
              className={styles.next}
              onClick={() => onSelectDay(nextDay.dateTime)}
            >
              <span className={styles.next__label}>Next release</span>
              <span className={styles.next__text}>
                {nextDay.day} {nextDay.weekday} — {nextDay.games[0]?.name}
                {nextDay.games.length > 1 &&
                  ` and ${nextDay.games.length - 1} more`}
              </span>
            </button>
          )}
        </section>
      )}
    </div>
  );
};
