"use client";

import { FC } from "react";
import Link from "next/link";
import styles from "./HubPage.module.scss";
import { Box } from "@/src/lib/shared/ui/Box";
import { BGImage } from "@/src/lib/shared/ui/BGImage";
import { Breadcrumbs } from "@/src/lib/shared/ui/Breadcrumbs";
import { GameCard } from "@/src/lib/widgets/game/GameCard";
import { GamesCards } from "@/src/lib/widgets/game/GamesCards";
import { SectionTitle } from "@/src/lib/shared/ui/SectionTitle";
import { Button } from "@/src/lib/shared/ui/Button";
import { IGameResponse } from "@mooncellar/schemas";
import {
  takeGames,
  takeHubGames,
  takeHubRecentGames,
} from "@/src/lib/shared/constants/games.const";
import { IHubCountSource, useHubCount } from "./useHubCount";

export interface IHubLinkSection {
  label: string;
  items: { name: string; href: string; count?: number; isActive?: boolean }[];
}

interface IHubPageProps {
  title: string;
  introTail: string;
  countSource: IHubCountSource;
  fallbackCount: number;
  breadcrumb: { name: string; href: string }[];
  topGames: IGameResponse[];
  topNote: string;
  middleTitle: string;
  middleHint?: string;
  recentGames?: IGameResponse[];
  allGames: IGameResponse[];
  allTitle: string;
  moreHref: string;
  linkSections: IHubLinkSection[];
}

const HUB_COLUMNS = 6;

const getYear = (game: IGameResponse) =>
  game.first_release
    ? new Date(game.first_release * 1000).getFullYear()
    : undefined;

export const HubPage: FC<IHubPageProps> = ({
  title,
  introTail,
  countSource,
  fallbackCount,
  breadcrumb,
  topGames,
  topNote,
  middleTitle,
  middleHint,
  recentGames,
  allGames,
  allTitle,
  moreHref,
  linkSections,
}) => {
  const [hero, ...rest] = topGames;
  const count = useHubCount(countSource, fallbackCount);
  const formattedCount = count?.toLocaleString("en-US");
  const stats = [
    { value: formattedCount, label: "games" },
    {
      value: count === undefined ? undefined : `${Math.ceil(count / takeGames)}`,
      label: "pages",
    },
  ].filter(({ value }) => value !== undefined);

  return (
    <>
      <BGImage game={hero} />
      <div className={styles.hub}>
        <Box contentStyle={{ gap: "var(--gap-x4)" }}>
          <Breadcrumbs items={breadcrumb} />
          <SectionTitle as="h1" variant="display">
            {title}
          </SectionTitle>
          <div className={styles.hub__stats}>
            {stats.map(({ value, label }) => (
              <span key={label} className={styles.hub__stat}>
                <b>{value}</b> {label}
              </span>
            ))}
          </div>
          <p className={styles.hub__intro}>
            {!!formattedCount && `${formattedCount} `}
            {introTail}
          </p>
        </Box>

        {!!hero && (
          <Box contentStyle={{ gap: "var(--gap-x5)" }}>
            <SectionTitle as="h2">Most popular</SectionTitle>
            <div className={styles.hub__top}>
              <div className={styles.hub__feature}>
                <GameCard game={hero} priority />
                <div className={styles.hub__featureInfo}>
                  <span className={styles.hub__featureRank}>01</span>
                  <Link
                    href={`/games/${hero.slug}`}
                    className={styles.hub__featureName}
                  >
                    {hero.name}
                  </Link>
                  <span className={styles.hub__featureMeta}>
                    {getYear(hero)}
                  </span>
                </div>
              </div>
              {rest.map((game, index) => (
                <GameCard
                  key={game._id}
                  game={game}
                  rank={index + 2}
                  priority
                />
              ))}
            </div>
            <p className={styles.hub__note}>{topNote}</p>
          </Box>
        )}

        <Box contentStyle={{ gap: "var(--gap-x5)" }}>
          <SectionTitle as="h2">{middleTitle}</SectionTitle>
          {!!middleHint && <p className={styles.hub__note}>{middleHint}</p>}
          {!!recentGames?.length && (
            <GamesCards
              games={recentGames}
              columns={HUB_COLUMNS}
              limit={takeHubRecentGames}
              isWithoutScroll
            />
          )}
        </Box>

        <Box contentStyle={{ gap: "var(--gap-x5)", position: "relative" }}>
          <SectionTitle as="h2">{allTitle}</SectionTitle>
          <GamesCards
            games={allGames}
            columns={HUB_COLUMNS}
            limit={takeHubGames}
            isWithoutScroll
          />
          <Button href={moreHref} className={styles.hub__more}>
            Show all{!!formattedCount && ` ${formattedCount}`} games
          </Button>
        </Box>

        <Box contentStyle={{ gap: "var(--gap-x5)" }}>
          {linkSections.map(({ label, items }) => (
            <section key={label} className={styles.hub__links}>
              <span className={styles.hub__linksLabel}>{label}</span>
              <div className={styles.hub__chips}>
                {items.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={
                      item.isActive
                        ? `${styles.hub__chip} ${styles.hub__chip_active}`
                        : styles.hub__chip
                    }
                  >
                    {item.name}
                    {item.count !== undefined && (
                      <i className={styles.hub__chipCount}>
                        {item.count.toLocaleString("en-US")}
                      </i>
                    )}
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </Box>
      </div>
    </>
  );
};
