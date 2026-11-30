"use client";

import { FC } from "react";
import classNames from "classnames";
import { IUpcomingReleaseGroup } from "@mooncellar/schemas";
import { buildReleaseCalendar } from "@/src/lib/entities/game/model";
import { BGImage } from "@/src/lib/shared/ui/BGImage";
import { Box } from "@/src/lib/shared/ui/Box";
import { Breadcrumbs } from "@/src/lib/shared/ui/Breadcrumbs";
import { EmptyState } from "@/src/lib/shared/ui/EmptyState";
import { SectionTitle } from "@/src/lib/shared/ui/SectionTitle";
import { CALENDAR_PATH } from "@/src/lib/shared/constants";
import { CalendarMonth } from "@/src/lib/widgets/calendar/CalendarMonth";
import { CalendarTonight } from "@/src/lib/widgets/calendar/CalendarTonight";
import { CalendarUndated } from "@/src/lib/widgets/calendar/CalendarUndated";
import {
  CALENDAR_EMPTY_DESCRIPTION,
  CALENDAR_EMPTY_TITLE,
  CALENDAR_PAGE_LEDE,
  CALENDAR_PAGE_TITLE,
} from "./ReleaseCalendarPage.constants";
import styles from "./ReleaseCalendarPage.module.scss";

interface IReleaseCalendarPageProps {
  groups: IUpcomingReleaseGroup[];
  now: number;
}

export const ReleaseCalendarPage: FC<IReleaseCalendarPageProps> = ({
  groups,
  now,
}) => {
  const calendar = buildReleaseCalendar(groups, now);
  const [first, ...rest] = calendar.months;
  const currentMonth = calendar.today.dateTime.slice(0, 7);

  return (
    <>
      <BGImage />
      <div className={styles.container}>
        <Box contentStyle={{ gap: "var(--gap-x4)" }}>
          <Breadcrumbs
            items={[
              { name: "Home", href: "/" },
              { name: CALENDAR_PAGE_TITLE, href: CALENDAR_PATH },
            ]}
          />
          <div className={styles.head}>
            <div className={styles.head__text}>
              <SectionTitle as="h1" variant="display">
                {CALENDAR_PAGE_TITLE}
              </SectionTitle>
              <p className={styles.lede}>{CALENDAR_PAGE_LEDE}</p>
            </div>
            <dl className={styles.stats}>
              <div className={styles.stat}>
                <dt>Upcoming</dt>
                <dd>{calendar.total}</dd>
              </div>
              <div className={styles.stat}>
                <dt>With a date</dt>
                <dd>{calendar.dated}</dd>
              </div>
              <div className={styles.stat}>
                <dt>No date yet</dt>
                <dd>{calendar.undated.length}</dd>
              </div>
            </dl>
          </div>
          <nav className={styles.months} aria-label="Jump to a month">
            {calendar.months.map((month) => (
              <a
                key={month.key}
                href={`#month-${month.key}`}
                className={classNames(
                  styles.month,
                  month.key === currentMonth && styles.month_current
                )}
              >
                {month.label}
                <span className={styles.month__count}>{month.count}</span>
              </a>
            ))}
            {!!calendar.undated.length && (
              <a href="#undated" className={styles.month}>
                No date yet
                <span className={styles.month__count}>
                  {calendar.undated.length}
                </span>
              </a>
            )}
          </nav>
        </Box>

        {first ? (
          <div className={styles.pair}>
            <Box
              id={`month-${first.key}`}
              title={first.label}
              titleCount={first.count}
            >
              <CalendarMonth month={first} today={calendar.today.dateTime} />
            </Box>
            <Box title="Tonight">
              <CalendarTonight today={calendar.today} week={calendar.week} />
            </Box>
          </div>
        ) : (
          <Box>
            <EmptyState
              title={CALENDAR_EMPTY_TITLE}
              description={CALENDAR_EMPTY_DESCRIPTION}
            />
          </Box>
        )}

        {rest.map((month) => (
          <Box
            key={month.key}
            id={`month-${month.key}`}
            title={month.label}
            titleCount={month.count}
          >
            <CalendarMonth month={month} today={calendar.today.dateTime} />
          </Box>
        ))}

        {!!calendar.undated.length && (
          <Box
            id="undated"
            title="No date yet"
            titleCount={calendar.undated.length}
          >
            <CalendarUndated releases={calendar.undated} />
          </Box>
        )}
      </div>
    </>
  );
};
