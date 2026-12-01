"use client";

import { FC, useState } from "react";
import { IUpcomingReleaseGroup } from "@mooncellar/schemas";
import {
  IReleaseCalendar,
  buildReleaseCalendar,
} from "@/src/lib/entities/game/model";
import { BGImage } from "@/src/lib/shared/ui/BGImage";
import { Box } from "@/src/lib/shared/ui/Box";
import { Breadcrumbs } from "@/src/lib/shared/ui/Breadcrumbs";
import { EmptyState } from "@/src/lib/shared/ui/EmptyState";
import { SectionTitle } from "@/src/lib/shared/ui/SectionTitle";
import { Tabs } from "@/src/lib/shared/ui/Tabs";
import { CALENDAR_PATH } from "@/src/lib/shared/constants";
import { CalendarCancelled } from "@/src/lib/widgets/calendar/CalendarCancelled";
import { CalendarDay } from "@/src/lib/widgets/calendar/CalendarDay";
import { CalendarMonth } from "@/src/lib/widgets/calendar/CalendarMonth";
import {
  CALENDAR_CANCELLED_TITLE,
  CALENDAR_EMPTY_DESCRIPTION,
  CALENDAR_EMPTY_TITLE,
  CALENDAR_PAGE_LEDE,
  CALENDAR_PAGE_TITLE,
} from "./ReleaseCalendarPage.constants";
import styles from "./ReleaseCalendarPage.module.scss";

const getDefaultMonthIndex = (calendar: IReleaseCalendar): number => {
  const todayKey = calendar.today.dateTime.slice(0, 7);
  const current = calendar.months.findIndex((month) => month.key === todayKey);

  if (current >= 0) return current;

  const upcoming = calendar.months.findIndex((month) => month.key > todayKey);

  return upcoming >= 0 ? upcoming : 0;
};

const getShortMonth = (label: string): string => label.slice(0, 3);

interface IReleaseCalendarPageProps {
  groups: IUpcomingReleaseGroup[];
  now: number;
}

export const ReleaseCalendarPage: FC<IReleaseCalendarPageProps> = ({
  groups,
  now,
}) => {
  const calendar = buildReleaseCalendar(groups, now);
  const [monthIndex, setMonthIndex] = useState(() =>
    getDefaultMonthIndex(calendar)
  );
  const [selectedDay, setSelectedDay] = useState(calendar.today.dateTime);
  const month =
    calendar.months[Math.min(monthIndex, calendar.months.length - 1)];

  const selectMonth = (index: number) => {
    const next = calendar.months[index];

    if (!next) return;

    setMonthIndex(index);
    setSelectedDay((current) =>
      next.days.some((day) => day.dateTime === current)
        ? current
        : next.days[0].dateTime
    );
  };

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
                <dd>{calendar.dated}</dd>
              </div>
              <div className={styles.stat}>
                <dt>Cancelled</dt>
                <dd>{calendar.cancelled.length}</dd>
              </div>
            </dl>
          </div>
        </Box>

        {month ? (
          <>
            <Box title={month.label} titleCount={month.count}>
              <div className={styles.months}>
                <Tabs
                  theme="segmented"
                  ariaLabel="Choose a month"
                  isFit
                  isWrap
                  mobileMenuTitle="Month"
                  contents={calendar.months.map((item, index) => ({
                    tabName: getShortMonth(item.label),
                    count: item.count,
                    ariaLabel: `${item.label}, ${item.count} releases`,
                    onTabClick: () => selectMonth(index),
                  }))}
                  defaultTabIndex={monthIndex}
                  isUseDefaultIndex
                />
              </div>
              <CalendarMonth
                month={month}
                today={calendar.today.dateTime}
                selected={selectedDay}
                onSelectDay={setSelectedDay}
              />
            </Box>
            <Box title="On this day">
              <CalendarDay
                days={calendar.days}
                selected={selectedDay}
                onSelectDay={setSelectedDay}
              />
            </Box>
            {!!calendar.cancelled.length && (
              <Box
                title={CALENDAR_CANCELLED_TITLE}
                titleCount={calendar.cancelled.length}
              >
                <CalendarCancelled items={calendar.cancelled} />
              </Box>
            )}
          </>
        ) : (
          <Box>
            <EmptyState
              title={CALENDAR_EMPTY_TITLE}
              description={CALENDAR_EMPTY_DESCRIPTION}
            />
          </Box>
        )}
      </div>
    </>
  );
};
