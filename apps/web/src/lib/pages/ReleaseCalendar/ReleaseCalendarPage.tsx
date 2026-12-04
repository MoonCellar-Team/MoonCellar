"use client";

import { FC, useMemo, useState } from "react";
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
import { ToggleSwitch } from "@/src/lib/shared/ui/ToggleSwitch";
import { CALENDAR_PATH } from "@/src/lib/shared/constants";
import { CalendarCancelled } from "@/src/lib/widgets/calendar/CalendarCancelled";
import { CalendarDay } from "@/src/lib/widgets/calendar/CalendarDay";
import { CalendarMonth } from "@/src/lib/widgets/calendar/CalendarMonth";
import {
  CALENDAR_CANCELLED_TITLE,
  CALENDAR_EMPTY_DESCRIPTION,
  CALENDAR_EMPTY_TITLE,
  CALENDAR_MY_GAMES_ANY,
  CALENDAR_MY_GAMES_EMPTY_DESCRIPTION,
  CALENDAR_MY_GAMES_EMPTY_TITLE,
  CALENDAR_MY_GAMES_LABEL,
  CALENDAR_MY_GAMES_ONLY,
  CALENDAR_PAGE_LEDE,
  CALENDAR_PAGE_TITLE,
} from "./ReleaseCalendarPage.constants";
import styles from "./ReleaseCalendarPage.module.scss";

interface ICalendarSelection {
  monthIndex: number;
  selectedDay: string;
}

const getDefaultMonthIndex = (calendar: IReleaseCalendar): number => {
  const todayKey = calendar.today.dateTime.slice(0, 7);
  const current = calendar.months.findIndex((month) => month.key === todayKey);

  if (current >= 0) return current;

  const upcoming = calendar.months.findIndex((month) => month.key > todayKey);

  return upcoming >= 0 ? upcoming : 0;
};

const getMonthSelection = (
  calendar: IReleaseCalendar,
  index: number,
  selectedDay: string
): ICalendarSelection => {
  const month = calendar.months[index];

  if (!month) return { monthIndex: index, selectedDay };

  return {
    monthIndex: index,
    selectedDay: month.days.some((day) => day.dateTime === selectedDay)
      ? selectedDay
      : month.days[0]?.dateTime ?? `${month.key}-01`,
  };
};

const getDefaultSelection = (calendar: IReleaseCalendar): ICalendarSelection =>
  getMonthSelection(
    calendar,
    getDefaultMonthIndex(calendar),
    calendar.today.dateTime
  );

const getShortMonth = (label: string): string => label.slice(0, 3);

interface IReleaseCalendarPageProps {
  groups: IUpcomingReleaseGroup[];
  wishlistGroups?: IUpcomingReleaseGroup[];
  now: number;
}

export const ReleaseCalendarPage: FC<IReleaseCalendarPageProps> = ({
  groups,
  wishlistGroups,
  now,
}) => {
  const allCalendar = useMemo(
    () => buildReleaseCalendar(groups, now),
    [groups, now]
  );
  const wishlistCalendar = useMemo(
    () =>
      wishlistGroups ? buildReleaseCalendar(wishlistGroups, now) : undefined,
    [wishlistGroups, now]
  );
  const [isMyGames, setIsMyGames] = useState(false);
  const [selection, setSelection] = useState<ICalendarSelection>(() =>
    getDefaultSelection(allCalendar)
  );
  const isWishlist = isMyGames && !!wishlistCalendar;
  const calendar =
    isWishlist && wishlistCalendar ? wishlistCalendar : allCalendar;
  const monthIndex = Math.min(
    selection.monthIndex,
    Math.max(calendar.months.length - 1, 0)
  );
  const month = calendar.months[monthIndex];

  const selectMonth = (index: number) =>
    setSelection((current) =>
      getMonthSelection(calendar, index, current.selectedDay)
    );

  const selectDay = (dateTime: string) =>
    setSelection((current) => ({ ...current, selectedDay: dateTime }));

  const selectCalendar = (isWishedOnly: boolean) => {
    const next =
      isWishedOnly && wishlistCalendar ? wishlistCalendar : allCalendar;

    setIsMyGames(isWishedOnly && !!wishlistCalendar);
    setSelection(
      getMonthSelection(next, getDefaultMonthIndex(next), next.today.dateTime)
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
            <div className={styles.head__aside}>
              <dl className={styles.stats}>
                <div className={styles.stat}>
                  <dt>Releases</dt>
                  <dd>{calendar.dated}</dd>
                </div>
                <div className={styles.stat}>
                  <dt>Cancelled</dt>
                  <dd>{calendar.cancelled.length}</dd>
                </div>
              </dl>
              {!!wishlistCalendar && (
                <ToggleSwitch
                  isColorless
                  leftContent={CALENDAR_MY_GAMES_ANY}
                  rightContent={CALENDAR_MY_GAMES_ONLY}
                  label={CALENDAR_MY_GAMES_LABEL}
                  labelPosition="end"
                  checked={isWishlist}
                  onChange={selectCalendar}
                />
              )}
            </div>
          </div>
        </Box>

        {month && calendar.dated ? (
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
                selected={selection.selectedDay}
                onSelectDay={selectDay}
              />
            </Box>
            <Box title="On this day">
              <CalendarDay
                days={calendar.days}
                selected={selection.selectedDay}
                onSelectDay={selectDay}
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
              title={
                isWishlist
                  ? CALENDAR_MY_GAMES_EMPTY_TITLE
                  : CALENDAR_EMPTY_TITLE
              }
              description={
                isWishlist
                  ? CALENDAR_MY_GAMES_EMPTY_DESCRIPTION
                  : CALENDAR_EMPTY_DESCRIPTION
              }
            />
          </Box>
        )}
      </div>
    </>
  );
};
