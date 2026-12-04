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
  day?: ICalendarDay;
  dateTime: string;
  nextDay?: ICalendarDay;
  isLoading: boolean;
  onSelectDay: (dateTime: string) => void;
}

export const CalendarDay: FC<ICalendarDayProps> = ({
  day,
  dateTime,
  nextDay,
  isLoading,
  onSelectDay,
}) => {
  const count = day?.count ?? 0;
  const games = day?.games ?? [];
  const isPending = isLoading && !games.length;
  const phase =
    day?.phase ?? getMoonPhase(new Date(dateTime).getTime() + DAY_MS / 2);

  return (
    <section id={`day-${dateTime}`} className={styles.panel}>
      <div className={styles.head}>
        <MoonPhase phase={phase} size="32" />
        <div className={styles.head__text}>
          <p className={styles.date}>{getDateLabel(dateTime)}</p>
          <p className={styles.note}>
            {isPending ? "Loading releases" : getCountNote(count)}
          </p>
        </div>
      </div>

      {isPending && <p className={styles.loading}>Loading releases…</p>}

      {!isPending && !!games.length && (
        <div className={styles.games}>
          {games.map((game) => (
            <div className={styles.card} key={game._id}>
              <GameCard game={game} />
              <span className={styles.card__name}>{game.name}</span>
            </div>
          ))}
        </div>
      )}

      {!isPending && !games.length && (
        <>
          <p className={styles.empty}>No releases on this day.</p>
          {nextDay && (
            <button
              type="button"
              className={styles.next}
              onClick={() => onSelectDay(nextDay.dateTime)}
            >
              <span className={styles.next__label}>Next release</span>
              <span className={styles.next__text}>
                {nextDay.day} {nextDay.weekday} — {getCountNote(nextDay.count)}
              </span>
            </button>
          )}
        </>
      )}
    </section>
  );
};
