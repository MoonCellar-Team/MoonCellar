import { Metadata } from "next";
import { IUpcomingReleaseGroup } from "@mooncellar/schemas";
import { ReleaseCalendarPage } from "@/src/lib/pages/ReleaseCalendar";
import {
  CALENDAR_PAGE_META_DESCRIPTION,
  CALENDAR_PAGE_META_KEYWORDS,
  CALENDAR_PAGE_TITLE,
  CALENDAR_RELEASES_PER_QUARTER,
} from "@/src/lib/pages/ReleaseCalendar/ReleaseCalendarPage.constants";
import { gamesApi } from "@/src/lib/shared/api";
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

const ReleaseCalendarPageRoute = async () => {
  const groups = await gamesApi
    .getUpcomingReleases({
      perQuarter: CALENDAR_RELEASES_PER_QUARTER,
      includeCancelled: true,
    })
    .then(({ data }) => data)
    .catch((error: unknown) => {
      console.error("Failed to load upcoming releases:", error);

      return [] as IUpcomingReleaseGroup[];
    });

  return (
    <>
      <JsonLd
        data={getBreadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: CALENDAR_PAGE_TITLE, path: "/calendar" },
        ])}
      />
      <ReleaseCalendarPage groups={groups} now={new Date().getTime()} />
    </>
  );
};

export default ReleaseCalendarPageRoute;
