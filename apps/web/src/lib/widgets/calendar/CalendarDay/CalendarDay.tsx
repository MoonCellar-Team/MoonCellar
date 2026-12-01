import { FC } from "react";
import Image from "next/image";
import Link from "next/link";
import { ICalendarDay } from "@/src/lib/entities/game/model";
import { MoonPhase } from "@/src/lib/shared/ui/MoonPhase";
import styles from "./CalendarDay.module.scss";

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
  week: ICalendarDay[];
  onSelectDay: (dateTime: string) => void;
}

export const CalendarDay: FC<ICalendarDayProps> = ({
  days,
  selected,
  week,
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
          <ul className={styles.games}>
            {day.games.map((game) => (
              <li key={game._id}>
                <Link href={`/games/${game.slug}`} className={styles.game}>
                  {game.cover && (
                    <Image
                      src={game.cover}
                      alt=""
                      width={34}
                      height={44}
                      className={styles.game__cover}
                    />
                  )}
                  <span className={styles.game__text}>
                    <span className={styles.game__name}>{game.name}</span>
                    {!!game.genres?.length && (
                      <span className={styles.game__genre}>
                        {game.genres[0]}
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {!selectedDay && (
        <section className={styles.panel}>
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

      <div className={styles.week}>
        <h3 className={styles.week__title}>This week</h3>
        {week.length ? (
          <ul className={styles.week__list}>
            {week.map((day) => (
              <li key={day.dateTime}>
                <button
                  type="button"
                  className={styles.week__row}
                  onClick={() => onSelectDay(day.dateTime)}
                >
                  <span className={styles.week__date}>
                    {day.day} {day.weekday}
                  </span>
                  <span className={styles.week__games}>
                    {day.games.map((game) => game.name).join(", ")}
                  </span>
                  {day.games.length > 1 && (
                    <span className={styles.week__count}>
                      {day.games.length}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.week__empty}>
            No dated release in the next week.
          </p>
        )}
      </div>
    </div>
  );
};
