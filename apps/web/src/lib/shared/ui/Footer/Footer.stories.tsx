import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Footer } from "./Footer";

const meta = {
  title: "Shared/Footer",
  component: Footer,
  args: {
    copyright: "© 2026 MoonCellar. All rights reserved.",
    links: [
      {
        name: "License agreement",
        href: "https://docs.mooncellar.space/license",
      },
      {
        name: "GitHub",
        href: "https://github.com/MoonCellar-Team/MoonCellar",
      },
    ],
    sourcesLabel: "Powered by",
    sources: [
      { name: "IGDB", href: "https://www.igdb.com" },
      { name: "HowLongToBeat", href: "https://howlongtobeat.com" },
      { name: "VNDB", href: "https://vndb.org" },
      { name: "Steam", href: "https://store.steampowered.com" },
      { name: "RetroAchievements", href: "https://retroachievements.org" },
    ],
  },
} satisfies Meta<typeof Footer>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const LongCopy: Story = {
  args: {
    copyright:
      "© 2026 MoonCellar. All rights reserved. Game metadata and cover art by IGDB, playtime estimates by HowLongToBeat.",
    links: [
      {
        name: "License agreement",
        href: "https://docs.mooncellar.space/license",
      },
      {
        name: "GitHub",
        href: "https://github.com/MoonCellar-Team/MoonCellar",
      },
      {
        name: "Releases",
        href: "https://github.com/MoonCellar-Team/MoonCellar/releases",
      },
    ],
  },
};

export const WithoutSources: Story = {
  args: {
    sources: [],
  },
};
