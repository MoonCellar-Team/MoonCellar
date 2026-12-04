import { Metadata } from "next";
import { cookies } from "next/headers";
import { IGameResponse, IUpcomingReleaseGroup } from "@mooncellar/schemas";
import { ReleaseCalendarPage } from "@/src/lib/pages/ReleaseCalendar";
import {
  CALENDAR_PAGE_META_DESCRIPTION,
  CALENDAR_PAGE_META_KEYWORDS,
  CALENDAR_PAGE_TITLE,
} from "@/src/lib/pages/ReleaseCalendar/ReleaseCalendarPage.constants";
import { gamesApi } from "@/src/lib/shared/api";
import {
  ACCESS_TOKEN,
  CALENDAR_MONTHS_BEFORE,
  CALENDAR_RELEASES_MONTHS,
} from "@/src/lib/shared/constants";
import { JsonLd } from "@/src/lib/shared/ui/JsonLd";
import { getBreadcrumbJsonLd } from "@/src/lib/shared/utils/json-ld.utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: CALENDAR_PAGE_TITLE,
  description: CALENDAR_PAGE_META_DESCRIPTION,
  keywords: CALENDAR_PAGE_META_KEYWORDS,
  alternates: {
    canonical: "/calendar",
  },
};

const getCalendar = () =>
  gamesApi
    .getUpcomingCalendar({
      fromMonth: -CALENDAR_MONTHS_BEFORE,
      months: CALENDAR_RELEASES_MONTHS,
    })
    .then(({ data }) => data)
    .catch((error: unknown) => {
      console.error("Failed to load the release calendar:", error);

      return { days: [], cancelled: [] as IGameResponse[] };
    });

const getTodayGames = (date: string) =>
  gamesApi
    .getUpcomingDayGames(date)
    .then(({ data }) => data)
    .catch((error: unknown) => {
      console.error("Failed to load today's releases:", error);

      return [] as IGameResponse[];
    });

const getWishlistGroups = async (cookieHeader: string) => {
  if (!cookieHeader) return undefined;

  return gamesApi
    .getWishlistUpcomingReleases(cookieHeader, {
      fromMonth: -CALENDAR_MONTHS_BEFORE,
      months: CALENDAR_RELEASES_MONTHS,
    })
    .then(({ data }) => data)
    .catch((error: unknown) => {
      console.error("Failed to load the wished releases:", error);

      return undefined;
    });
};

const ReleaseCalendarPageRoute = async () => {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();
  const isSignedIn = !!cookieStore.get(ACCESS_TOKEN)?.value;
  const now = new Date().getTime();
  const today = new Date(now).toISOString().slice(0, 10);

  const [calendar, todayGames, wishlistGroups] = await Promise.all([
    getCalendar(),
    getTodayGames(today),
    isSignedIn ? getWishlistGroups(cookieHeader) : undefined,
  ]);

  return (
    <>
      <JsonLd
        data={getBreadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: CALENDAR_PAGE_TITLE, path: "/calendar" },
        ])}
      />
      <ReleaseCalendarPage
        days={calendar.days}
        cancelled={calendar.cancelled}
        todayGames={todayGames}
        wishlistGroups={wishlistGroups}
        now={now}
      />
    </>
  );
};

export default ReleaseCalendarPageRoute;
