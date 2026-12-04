# Footer

The site-wide footer strip: one `Box` holding two groups — the copyright line with the project
links on the left, the data-source credits on the right — in the 12px compact row of option C in
`docs/mockups/footer.html`.

## When to use

- Once per page, after the page's own blocks and inside `main.container`; `SiteLayout` mounts it.
- Not on the status hub: `status.mooncellar.space` has its own shell (`StatusLayout`) and does
  not take the site footer.
- Not for per-page credits, related links or a second navigation row — those are page content.

## API

| Prop           | Type            | Default | Purpose                                                       |
| -------------- | --------------- | ------- | ------------------------------------------------------------- |
| `copyright`    | `string`        | —       | The whole sentence, year included; the caller owns the wording |
| `links`        | `IFooterLink[]` | —       | Project and legal links after the copyright; hidden when empty |
| `sourcesLabel` | `string`        | —       | Visible label before the credits, "Powered by"                 |
| `sources`      | `IFooterLink[]` | —       | Data sources, joined by commas and a final " and"; hidden when empty |
| `className`    | `string`        | —       | Extra class on the `<footer>` element                          |

`IFooterLink` is `{ name: string; href: string }` and is exported from the slice. `href` is the
React key, so every entry needs a distinct one.

## Usage

```tsx
import { Footer } from "@/src/lib/shared/ui/Footer";

<Footer
  copyright={`© ${new Date().getFullYear()} MoonCellar. All rights reserved.`}
  links={[
    {
      name: "License agreement",
      href: "https://docs.mooncellar.space/license",
    },
    {
      name: "GitHub",
      href: "https://github.com/MoonCellar-Team/MoonCellar",
    },
  ]}
  sourcesLabel="Powered by"
  sources={[
    { name: "IGDB", href: "https://www.igdb.com" },
    { name: "HowLongToBeat", href: "https://howlongtobeat.com" },
    { name: "VNDB", href: "https://vndb.org" },
    { name: "Steam", href: "https://store.steampowered.com" },
    { name: "RetroAchievements", href: "https://retroachievements.org" },
  ]}
/>;
```

The site's own callers pass `SITE_FOOTER_SOURCES` from `src/lib/app/ui/Layout/footer.data.ts`;
RetroAchievements is its last entry and ends the "Powered by" sentence.

## Rules and gotchas

- **The component already renders its `Box`.** Do not wrap it in another panel; it owns its
  content padding (`--padding-x3` block, `--padding-x5` inline, tightened to `--padding-x3`
  below `$screenMd`) and the `--padding-x6` gap above itself.
- **`margin-top: auto` pins the strip to the bottom when the page is shorter than the viewport**;
  it only works because `SiteLayout` makes the page a flex column. The gap above the panel is
  `padding-top`, not a margin, so it survives the auto margin.
- **The row has exactly two parts: the left group (copyright and links) and the sources on the
  right.** There is no third, centred element; the sources are pushed right by `margin-left: auto`,
  so adding a block between them would break the pair.
- **Below `$screenMd` (768px) the row stacks** — the left group (copyright, then links), then the
  label on its own line with the sources under it. Do not turn the sources into a flex row: the
  commas become separate flex items and each lands on its own line.
- **The year is a prop, never computed inside.** A shared component does not know the product
  name or the wording of the licence line; the caller passes the finished sentence.
- **Links are 12px but keep a 24px minimum height**, so the tap target survives the small type.
  They brighten to `--color-text-primary` on hover and take the accent focus ring.
- **Every link opens in a new tab** with `target="_blank"` and `rel="noopener noreferrer"`, so a
  reader does not lose the page they were on; keep both attributes on any new link.
- **No logo here.** The wordmark belongs to the header (`docs/branding.md`); a second copy in the
  footer competes with it.
- **Only shared tokens.** The strip is 12px `--color-text-muted`; there are no values of its own
  to promote into `vars/`.
- It has no `"use client"` directive, but `Box` uses hooks, so it is mounted from a client
  component (`SiteLayout`); importing it into a route under `src/app/` would need a wrapper.

## Storybook

`Shared/Footer` — `Default`, `LongCopy`, `WithoutSources`.
