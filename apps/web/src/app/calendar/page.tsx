import { Metadata } from "next";
import { cookies } from "next/headers";
import { IUpcomingReleaseGroup } from "@mooncellar/schemas";
import { ReleaseCalendarPage } from "@/src/lib/pages/ReleaseCalendar";
import {
  CALENDAR_PAGE_META_DESCRIPTION,
  CALENDAR_PAGE_META_KEYWORDS,
  CALENDAR_PAGE_TITLE,
  CALENDAR_RELEASES_PER_QUARTER,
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

const getReleaseWindow = (months: number, fromMonth: number) =>
  gamesApi
    .getUpcomingReleases({
      perQuarter: CALENDAR_RELEASES_PER_QUARTER,
      includeCancelled: true,
      fromMonth,
      months,
    })
    .then(({ data }) => data)
    .catch((error: unknown) => {
      console.error("Failed to load upcoming releases:", error);

      return [] as IUpcomingReleaseGroup[];
    });

const getGroups = () =>
  Promise.all([
    getReleaseWindow(CALENDAR_MONTHS_BEFORE, -CALENDAR_MONTHS_BEFORE),
    getReleaseWindow(CALENDAR_RELEASES_MONTHS - CALENDAR_MONTHS_BEFORE, 0),
  ]).then(([past, upcoming]) => [...past, ...upcoming]);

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

  const [groups, wishlistGroups] = await Promise.all([
    getGroups(),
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
        groups={groups}
        wishlistGroups={wishlistGroups}
        now={new Date().getTime()}
      />
    </>
  );
};

export default ReleaseCalendarPageRoute;
