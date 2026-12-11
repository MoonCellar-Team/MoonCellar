"use client";

import Image from "next/image";
import Link from "next/link";
import { FC } from "react";
import { IGameResponse, IUpcomingReleaseGroup } from "@mooncellar/schemas";
import styles from "./MainPage.module.scss";
import { ReleaseCalendar } from "@/src/lib/widgets/main/ReleaseCalendar";
import { CALENDAR_PATH } from "@/src/lib/shared/constants";
import { ReleaseRail } from "@/src/lib/widgets/main/ReleaseRail";
import { useHideAdult } from "@/src/lib/shared/hooks/useHideAdult";
import { useAuthStore } from "@/src/lib/shared/store/auth.store";
import { isAdultGame } from "@/src/lib/shared/utils/adult.utils";
import { getProfileHref } from "@/src/lib/shared/utils/links.utils";
import { openAuthModal } from "@/src/lib/shared/ui/AuthModal";
import { Box } from "@/src/lib/shared/ui/Box";
import { BGImage } from "@/src/lib/shared/ui/BGImage";
import { SectionTitle } from "@/src/lib/shared/ui/SectionTitle";
import {
  SvgBook,
  SvgGauntlet,
  SvgRetroAchievements,
  SvgSteam,
} from "@/src/lib/shared/ui/svg";
import {
  MAIN_PAGE_CALENDAR_TITLE,
  MAIN_PAGE_CELLAR_TITLE,
  MAIN_PAGE_DESCRIPTION,
  MAIN_PAGE_EYEBROW,
  MAIN_PAGE_GAUNTLET,
  MAIN_PAGE_RETROACHIEVEMENTS,
  MAIN_PAGE_STEAM,
  MAIN_PAGE_TITLE,
  MAIN_PAGE_VNDB,
} from "./MainPage.constants";

interface IMainPageHighlight {
  name: string;
  href: string;
  count: number;
}

export interface IMainPageGenre extends IMainPageHighlight {
  cover: string | null;
}

export interface IMainPagePlatform extends IMainPageHighlight {
  cover: string | null;
}

export interface IMainPageTheme extends IMainPageHighlight {
  cover: string | null;
}

export interface IMainPageCatalogue {
  gamesTotal: number;
  genresTotal: number;
  platformsTotal: number;
  genres: IMainPageGenre[];
  themes: IMainPageTheme[];
  platforms: IMainPagePlatform[];
}

interface IMainPageFeature {
  key: string;
  icon: FC<{ size: "24" }>;
  accent: string;
  eyebrow: string;
  title: string;
  text: string;
  link: string;
  href?: string | null;
  onClick?: (() => void) | null;
}

interface MainPageProps {
  games: {
    topRated: IGameResponse[];
    upcoming: IUpcomingReleaseGroup[];
    recent: IGameResponse[];
  };
  catalogue: IMainPageCatalogue;
  now: number;
}

const formatCount = (count: number) => count.toLocaleString("en-US");

export const MainPage: FC<MainPageProps> = ({ games, catalogue, now }) => {
  const hideAdult = useHideAdult();
  const userName = useAuthStore((state) => state.profile?.userName);

  const upcomingCount = games.upcoming.reduce(
    (total, group) => total + group.games.length,
    0
  );

  const stats = [
    { value: catalogue.gamesTotal, label: "games catalogued" },
    { value: catalogue.genresTotal, label: "genres" },
    { value: catalogue.platformsTotal, label: "platforms" },
  ].filter(({ value }) => value > 0);

  const features = [
    {
      key: "steam",
      icon: SvgSteam,
      accent: styles.feature_steam,
      ...MAIN_PAGE_STEAM,
      href: userName ? getProfileHref(userName, "settings") : null,
      onClick: userName ? null : () => openAuthModal(),
    },
    {
      key: "vndb",
      icon: SvgBook,
      accent: styles.feature_vndb,
      ...MAIN_PAGE_VNDB,
    },
    {
      key: "gauntlet",
      icon: SvgGauntlet,
      accent: styles.feature_gauntlet,
      ...MAIN_PAGE_GAUNTLET,
    },
    {
      key: "retroachievements",
      icon: SvgRetroAchievements,
      accent: styles.feature_ra,
      ...MAIN_PAGE_RETROACHIEVEMENTS,
    },
  ];

  return (
    <>
      <BGImage />
      <div className={styles.container}>
        <Box classNameContent={styles.banner}>
          <div className={styles.banner__text}>
            <span className={styles.eyebrow}>{MAIN_PAGE_EYEBROW}</span>
            <SectionTitle as="h1" variant="display">
              {MAIN_PAGE_TITLE}
            </SectionTitle>
            <p className={styles.text}>{MAIN_PAGE_DESCRIPTION}</p>
            {!!stats.length && (
              <dl className={styles.stats}>
                {stats.map(({ value, label }) => (
                  <div className={styles.stat} key={label}>
                    <dt className={styles.stat__label}>{label}</dt>
                    <dd className={styles.stat__value}>{formatCount(value)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
          <div className={styles.games}>
            <div className={styles.games__stack}>
              {games.topRated.slice(0, 3).map((game) => (
                <div key={game._id} className={styles.game}>
                  {game.cover && !(hideAdult && isAdultGame(game)) ? (
                    <Image
                      className={styles.game__image}
                      src={game.cover}
                      alt={game.name}
                      width={200}
                      height={280}
                      priority
                    />
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </Box>
        {!!upcomingCount && (
          <Box
            title={MAIN_PAGE_CALENDAR_TITLE}
            titleCount={upcomingCount}
            titleAction={
              <Link href={CALENDAR_PATH} className={styles.calendar__link}>
                Full calendar
              </Link>
            }
          >
            <ReleaseCalendar groups={games.upcoming} now={now} />
          </Box>
        )}
        {!!games.recent.length && (
          <Box title="Out now">
            <ReleaseRail games={games.recent} withDate />
          </Box>
        )}
        <div className={styles.features}>
          {features.map(
            ({
              key,
              icon: Icon,
              accent,
              eyebrow,
              title,
              text,
              link,
              href,
              onClick,
            }: IMainPageFeature) => (
              <Box
                key={key}
                wrapperStyle={{ height: "100%" }}
                templateStyle={{ height: "100%" }}
                classNameContent={`${styles.feature} ${accent}`}
              >
                <span className={styles.feature__icon}>
                  <Icon size="24" />
                </span>
                <span className={styles.feature__eyebrow}>{eyebrow}</span>
                <h2 className={styles.feature__title}>{title}</h2>
                <p className={styles.feature__text}>{text}</p>
                {href ? (
                  <Link className={styles.feature__link} href={href}>
                    {link}
                  </Link>
                ) : onClick ? (
                  <button
                    type="button"
                    className={styles.feature__link}
                    onClick={onClick}
                  >
                    {link}
                  </button>
                ) : null}
              </Box>
            )
          )}
        </div>
        {(!!catalogue.genres.length || !!catalogue.themes.length) && (
          <Box title={MAIN_PAGE_CELLAR_TITLE} classNameContent={styles.cellar}>
            {!!catalogue.genres.length && (
              <ul className={styles.genres}>
                {catalogue.genres.map(({ name, href, count, cover }) => (
                  <li key={href}>
                    <Link href={href} className={styles.genre}>
                      {cover ? (
                        <Image
                          className={styles.tile__cover}
                          src={cover}
                          alt=""
                          width={320}
                          height={160}
                          sizes="(max-width: 900px) 50vw, 33vw"
                        />
                      ) : null}
                      <span className={styles.tile__text}>
                        <span className={styles.tile__name}>{name}</span>
                        <span className={styles.tile__count}>
                          {formatCount(count)} games
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {!!catalogue.themes.length && (
              <ul className={styles.themes}>
                {catalogue.themes.map(({ name, href, count, cover }) => (
                  <li key={href}>
                    <Link href={href} className={styles.genre}>
                      {cover ? (
                        <Image
                          className={styles.tile__cover}
                          src={cover}
                          alt=""
                          width={320}
                          height={160}
                          sizes="(max-width: 900px) 50vw, (max-width: 1100px) 33vw, 16vw"
                        />
                      ) : null}
                      <span className={styles.tile__text}>
                        <span className={styles.tile__name}>{name}</span>
                        <span className={styles.tile__count}>
                          {formatCount(count)} games
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {!!catalogue.platforms.length && (
              <ul className={styles.platforms}>
                {catalogue.platforms.map(({ name, href, count, cover }) => (
                  <li key={href}>
                    <Link href={href} className={styles.platform}>
                      {cover ? (
                        <Image
                          className={styles.tile__cover}
                          src={cover}
                          alt=""
                          width={320}
                          height={200}
                          sizes="(max-width: 900px) 50vw, 20vw"
                        />
                      ) : null}
                      <span className={styles.tile__text}>
                        <span className={styles.platform__name}>{name}</span>
                        <span className={styles.tile__count}>
                          {formatCount(count)} games
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Box>
        )}
      </div>
    </>
  );
};
