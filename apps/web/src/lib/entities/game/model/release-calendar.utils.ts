import { IGameResponse, IUpcomingReleaseGroup } from "@mooncellar/schemas";
import {
  CALENDAR_MONTHS_BEFORE,
  CALENDAR_RELEASES_MONTHS,
} from "@/src/lib/shared/constants/common";
import { getMoonPhase } from "@/src/lib/shared/utils/moon.utils";
import { formatReleaseDate, isExactReleaseDay } from "./release-date.utils";

const DAY_MS = 86_400_000;

export const CALENDAR_WEEKDAYS = [
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
  "Sun",
];

export interface ICalendarDay {
  dateTime: string;
  day: number;
  weekday: string;
  monthKey: string;
  phase: number;
  games: IGameResponse[];
}

export interface ICalendarMonth {
  key: string;
  label: string;
  days: ICalendarDay[];
  count: number;
}

export interface ICalendarToday {
  dateTime: string;
  label: string;
  phase: number;
  games: IGameResponse[];
}

export interface ICalendarCancelled {
  game: IGameResponse;
  release: string | null;
}

export interface ICalendarCell {
  key: string;
  dateTime?: string;
  dayNumber?: number;
  weekday?: string;
  phase?: number;
  day?: ICalendarDay;
  isToday: boolean;
}

export interface IReleaseCalendar {
  months: ICalendarMonth[];
  days: ICalendarDay[];
  today: ICalendarToday;
  total: number;
  dated: number;
  cancelled: ICalendarCancelled[];
  from: string;
  to: string;
}

const startOfUtcDay = (ms: number) => Math.floor(ms / DAY_MS) * DAY_MS;

const toDateTime = (ms: number) => new Date(ms).toISOString().slice(0, 10);

const formatUtc = (ms: number, options: Intl.DateTimeFormatOptions) =>
  new Date(ms).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });

const toMonthKey = (ms: number) => {
  const date = new Date(ms);

  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(
    2,
    "0"
  )}`;
};

export const getMonthLabel = (monthKey: string): string => {
  const [year, month] = monthKey.split("-").map(Number);

  return formatUtc(Date.UTC(year, month - 1, 1), {
    month: "long",
    year: "numeric",
  });
};

const createDay = (dayMs: number, games: IGameResponse[]): ICalendarDay => ({
  dateTime: toDateTime(dayMs),
  day: new Date(dayMs).getUTCDate(),
  weekday: formatUtc(dayMs, { weekday: "short" }),
  monthKey: toMonthKey(dayMs),
  phase: getMoonPhase(dayMs + DAY_MS / 2),
  games,
});

export const buildReleaseCalendar = (
  groups: IUpcomingReleaseGroup[],
  nowMs: number
): IReleaseCalendar => {
  const todayMs = startOfUtcDay(nowMs);
  const now = new Date(nowMs);
  const windowStartMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth() - CALENDAR_MONTHS_BEFORE,
    1
  );
  const windowEndMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth() - CALENDAR_MONTHS_BEFORE + CALENDAR_RELEASES_MONTHS,
    1
  );
  const nights = new Map<number, IGameResponse[]>();
  const cancelled: ICalendarCancelled[] = [];
  const seen = new Set<string>();
  let total = 0;

  for (const group of groups) {
    for (const game of group.games) {
      const id = String(game._id);

      if (seen.has(id)) continue;

      seen.add(id);
      total += 1;

      const release = formatReleaseDate(game);

      if (game.status === "Cancelled") {
        cancelled.push({ game, release });
        continue;
      }

      if (!game.first_release || !isExactReleaseDay(release)) {
        continue;
      }

      const dayMs = Math.max(
        startOfUtcDay(game.first_release * 1000),
        windowStartMs
      );

      if (dayMs >= windowEndMs) continue;

      nights.set(dayMs, [...(nights.get(dayMs) ?? []), game]);
    }
  }

  if (!nights.has(todayMs)) nights.set(todayMs, []);

  const days = [...nights]
    .sort(([a], [b]) => a - b)
    .map(([dayMs, games]) => createDay(dayMs, games));

  const months: ICalendarMonth[] = [];
  const monthsByKey = new Map<string, ICalendarMonth>();

  for (let offset = 0; offset < CALENDAR_RELEASES_MONTHS; offset += 1) {
    const key = toMonthKey(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth() - CALENDAR_MONTHS_BEFORE + offset,
        1
      )
    );
    const month: ICalendarMonth = {
      key,
      label: getMonthLabel(key),
      days: [],
      count: 0,
    };

    months.push(month);
    monthsByKey.set(key, month);
  }

  for (const day of days) {
    const month = monthsByKey.get(day.monthKey);

    if (!month) continue;

    month.days.push(day);
    month.count += day.games.length;
  }

  cancelled.sort(
    (a, b) =>
      (a.game.first_release ?? 0) - (b.game.first_release ?? 0) ||
      a.game.name.localeCompare(b.game.name)
  );

  const dated = days.reduce((sum, day) => sum + day.games.length, 0);

  return {
    months,
    days,
    today: {
      dateTime: toDateTime(todayMs),
      label: formatUtc(todayMs, {
        weekday: "long",
        day: "numeric",
        month: "long",
      }),
      phase: getMoonPhase(todayMs + DAY_MS / 2),
      games: nights.get(todayMs) ?? [],
    },
    total,
    dated,
    cancelled,
    from: toDateTime(windowStartMs),
    to: toDateTime(windowEndMs - DAY_MS),
  };
};

export const buildMonthCells = (
  month: ICalendarMonth,
  today: string
): ICalendarCell[] => {
  const [year, monthNumber] = month.key.split("-").map(Number);
  const monthStartMs = Date.UTC(year, monthNumber - 1, 1);
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const lead = (new Date(monthStartMs).getUTCDay() + 6) % 7;
  const cells: ICalendarCell[] = [];

  for (let index = 0; index < lead; index += 1) {
    cells.push({ key: `${month.key}-lead-${index}`, isToday: false });
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    const dayMs = Date.UTC(year, monthNumber - 1, day);
    const dateTime = toDateTime(dayMs);
    const entry = month.days.find((item) => item.dateTime === dateTime);

    cells.push({
      key: dateTime,
      dateTime,
      dayNumber: day,
      weekday: formatUtc(dayMs, { weekday: "short" }),
      phase: getMoonPhase(dayMs + DAY_MS / 2),
      day: entry,
      isToday: dateTime === today,
    });
  }

  while (cells.length % 7) {
    cells.push({
      key: `${month.key}-tail-${cells.length}`,
      isToday: false,
    });
  }

  return cells;
};
