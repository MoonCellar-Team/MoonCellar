import { FC } from "react";
import Image from "next/image";
import classNames from "classnames";
import {
  CALENDAR_WEEKDAYS,
  ICalendarMonth,
  buildMonthCells,
} from "@/src/lib/entities/game/model";
import { MoonPhase } from "@/src/lib/shared/ui/MoonPhase";
import styles from "./CalendarMonth.module.scss";

const MAX_CELL_COVERS = 3;

const getCellLabel = (weekday: string, day: number, count: number): string => {
  if (!count) return `${weekday}, ${day}: no releases`;

  return `${weekday}, ${day}: ${count} ${count === 1 ? "release" : "releases"}`;
};

interface ICalendarMonthProps {
  month: ICalendarMonth;
  today: string;
  selected: string;
  onSelectDay: (dateTime: string) => void;
}

export const CalendarMonth: FC<ICalendarMonthProps> = ({
  month,
  today,
  selected,
  onSelectDay,
}) => {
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

          const count = cell.day?.games.length ?? 0;
          const isSelected = cell.dateTime === selected;

          return (
            <button
              key={cell.key}
              type="button"
              className={classNames(styles.cell, {
                [styles.cell_today]: cell.isToday,
                [styles.cell_selected]: isSelected,
              })}
              onClick={() => onSelectDay(cell.dateTime as string)}
              aria-pressed={isSelected}
              aria-label={getCellLabel(
                cell.weekday ?? "",
                cell.dayNumber as number,
                count
              )}
            >
              <span className={styles.cell__head}>
                <span className={styles.cell__num}>{cell.dayNumber}</span>
                <MoonPhase phase={cell.phase} size="12" />
              </span>
              {!!count && (
                <span className={styles.cell__marks}>
                  {cell.day?.games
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
                  {count > MAX_CELL_COVERS && (
                    <span className={styles.cell__more}>
                      +{count - MAX_CELL_COVERS}
                    </span>
                  )}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
