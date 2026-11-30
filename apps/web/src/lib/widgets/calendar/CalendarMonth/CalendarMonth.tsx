import { FC } from "react";
import Image from "next/image";
import Link from "next/link";
import classNames from "classnames";
import {
  CALENDAR_WEEKDAYS,
  ICalendarMonth,
  buildMonthCells,
} from "@/src/lib/entities/game/model";
import { MoonPhase } from "@/src/lib/shared/ui/MoonPhase";
import styles from "./CalendarMonth.module.scss";

const MAX_CELL_COVERS = 3;

interface ICalendarMonthProps {
  month: ICalendarMonth;
  today: string;
}

export const CalendarMonth: FC<ICalendarMonthProps> = ({ month, today }) => {
  const cells = buildMonthCells(month, today);

  return (
    <div className={styles.month}>
      <div className={styles.weekdays} aria-hidden="true">
        {CALENDAR_WEEKDAYS.map((weekday) => (
          <span key={weekday} className={styles.weekday}>
            {weekday}
          </span>
        ))}
      </div>

      <div className={styles.grid}>
        {cells.map((cell) => {
          if (!cell.dateTime) {
            return (
              <span
                key={cell.key}
                className={classNames(styles.cell, styles.cell_empty)}
              />
            );
          }

          const marks = cell.day ? (
            <span className={styles.cell__marks}>
              {cell.day.games
                .slice(0, MAX_CELL_COVERS)
                .map(
                  (game) =>
                    game.cover && (
                      <Image
                        key={game._id}
                        src={game.cover}
                        alt=""
                        width={17}
                        height={23}
                        className={styles.cell__cover}
                      />
                    )
                )}
              {cell.day.games.length > MAX_CELL_COVERS && (
                <span className={styles.cell__more}>
                  +{cell.day.games.length - MAX_CELL_COVERS}
                </span>
              )}
            </span>
          ) : null;

          const content = (
            <>
              <span className={styles.cell__head}>
                <span className={styles.cell__num}>{cell.dayNumber}</span>
                <MoonPhase phase={cell.phase} size="12" />
              </span>
              {marks}
            </>
          );

          return cell.day ? (
            <a
              key={cell.key}
              href={`#day-${cell.dateTime}`}
              className={classNames(
                styles.cell,
                cell.isToday && styles.cell_today
              )}
              aria-label={`${cell.day.weekday}, ${cell.day.day}: ${
                cell.day.games.length
              } ${cell.day.games.length === 1 ? "release" : "releases"}`}
            >
              {content}
            </a>
          ) : (
            <span
              key={cell.key}
              className={classNames(
                styles.cell,
                cell.isToday && styles.cell_today
              )}
            >
              {content}
            </span>
          );
        })}
      </div>

      <ul className={styles.days}>
        {month.days.map((day) => (
          <li
            key={day.dateTime}
            id={`day-${day.dateTime}`}
            className={styles.day}
          >
            <div className={styles.day__date}>
              <span className={styles.day__num}>{day.day}</span>
              <span className={styles.day__weekday}>{day.weekday}</span>
              <MoonPhase phase={day.phase} size="16" />
            </div>
            <ul className={styles.day__games}>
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
          </li>
        ))}
      </ul>
    </div>
  );
};
