import { IGameResponse, IUpcomingReleaseGroup } from "@mooncellar/schemas";
import { getMoonPhase } from "@/src/lib/shared/utils/moon.utils";
import { formatReleaseDate, isExactReleaseDay } from "./release-date.utils";

const DAY_MS = 86_400_000;
const WEEK_DAYS = 7;

const MONTH_NAMES = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];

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

export interface IUndatedRelease {
  game: IGameResponse;
  release: string | null;
}

export interface ICalendarToday {
  dateTime: string;
  label: string;
  phase: number;
  games: IGameResponse[];
}

export interface ICalendarCell {
  key: string;
  dateTime?: string;
  dayNumber?: number;
  phase?: number;
  day?: ICalendarDay;
  isToday: boolean;
}

export interface IReleaseCalendar {
  months: ICalendarMonth[];
  undated: IUndatedRelease[];
  today: ICalendarToday;
  week: ICalendarDay[];
  total: number;
  dated: number;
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

const getReleaseOrder = (release: string | null): number => {
  if (!release) return Number.MAX_SAFE_INTEGER;

  if (release.toLowerCase() === "tbd") return Number.MAX_SAFE_INTEGER - 1;

  const year = Number(release.match(/\d{4}/)?.[0] ?? 0);
  const quarter = release.match(/^Q([1-4])/);
  const monthName = release.slice(0, 3).toLowerCase();
  const monthIndex = MONTH_NAMES.indexOf(monthName);
  const month = quarter
    ? (Number(quarter[1]) - 1) * 3 + 1
    : monthIndex >= 0
      ? monthIndex + 1
      : 13;

  return year * 100 + month;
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
  const nights = new Map<number, IGameResponse[]>();
  const undated: IUndatedRelease[] = [];
  let total = 0;

  for (const group of groups) {
    for (const game of group.games) {
      total += 1;

      const release = formatReleaseDate(game);

      if (!game.first_release || !isExactReleaseDay(release)) {
        undated.push({ game, release });
        continue;
      }

      const dayMs = Math.max(startOfUtcDay(game.first_release * 1000), todayMs);

      nights.set(dayMs, [...(nights.get(dayMs) ?? []), game]);
    }
  }

  const days = [...nights]
    .sort(([a], [b]) => a - b)
    .map(([dayMs, games]) => createDay(dayMs, games));

  const months: ICalendarMonth[] = [];

  for (const day of days) {
    const current = months.find((month) => month.key === day.monthKey);

    if (current) {
      current.days.push(day);
      current.count += day.games.length;
      continue;
    }

    months.push({
      key: day.monthKey,
      label: getMonthLabel(day.monthKey),
      days: [day],
      count: day.games.length,
    });
  }

  undated.sort(
    (a, b) =>
      getReleaseOrder(a.release) - getReleaseOrder(b.release) ||
      a.game.name.localeCompare(b.game.name)
  );

  const week = days.filter((day) => {
    const dayMs = Date.parse(day.dateTime);
    const diff = dayMs - todayMs;

    return diff > 0 && diff < WEEK_DAYS * DAY_MS;
  });

  const dated = days.reduce((sum, day) => sum + day.games.length, 0);
  const lastDayMs = days.length
    ? Date.parse(days[days.length - 1].dateTime)
    : todayMs;

  return {
    months,
    undated,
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
    week,
    total,
    dated,
    from: toDateTime(todayMs),
    to: toDateTime(lastDayMs),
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
