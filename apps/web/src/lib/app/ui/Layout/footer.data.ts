import type { IFooterLink } from "@/src/lib/shared/ui/Footer";

export const SITE_FOOTER_LINKS: IFooterLink[] = [
  {
    name: "License agreement",
    href: "https://docs.mooncellar.space/license",
  },
  {
    name: "GitHub",
    href: "https://github.com/MoonCellar-Team/MoonCellar",
  },
];

export const SITE_FOOTER_SOURCES_LABEL = "Powered by";

export const SITE_FOOTER_SOURCES: IFooterLink[] = [
  { name: "IGDB", href: "https://www.igdb.com" },
  { name: "HowLongToBeat", href: "https://howlongtobeat.com" },
  { name: "VNDB", href: "https://vndb.org" },
  { name: "Steam", href: "https://store.steampowered.com" },
  { name: "RetroAchievements", href: "https://retroachievements.org" },
];

export const getSiteCopyright = () =>
  `© ${new Date().getFullYear()} MoonCellar. All rights reserved.`;
