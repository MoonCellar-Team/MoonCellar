"use client";

import { FC, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import classNames from "classnames";
import type { IPresenceNowPlaying } from "@mooncellar/schemas";
import {
  SvgClock,
  SvgGames,
  SvgMoon,
  SvgOpenWindow,
  SvgSteam,
  SvgTrophy,
} from "@/src/lib/shared/ui/svg";
import styles from "./NowPlayingBanner.module.scss";

interface NowPlayingBannerProps {
  presence: IPresenceNowPlaying;
}

const STATUS_LABELS: Record<string, string> = {
  playing: "Playing",
  completed: "Completed",
  backlog: "Backlog",
  wishlist: "Wishlist",
  dropped: "Dropped",
  played: "Played",
};

function formatElapsed(startedAt: string, nowMs: number): string {
  const startMs = Date.parse(startedAt);
  if (Number.isNaN(startMs)) return "";
  const diffMin = Math.max(0, Math.floor((nowMs - startMs) / 60_000));
  if (diffMin < 1) return "Just started";
  if (diffMin < 60) return `${diffMin}m`;
  const hours = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  return mins ? `${hours}h ${mins}m` : `${hours}h`;
}

function formatHours(hours: number): string {
  return Number.isInteger(hours) ? `${hours}h` : `${hours.toFixed(1)}h`;
}

export const NowPlayingBanner: FC<NowPlayingBannerProps> = ({ presence }) => {
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [bannerFailed, setBannerFailed] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);

  useEffect(() => {
    setBannerFailed(false);
  }, [presence.gameBanner]);

  useEffect(() => {
    setCoverFailed(false);
  }, [presence.gameCover]);

  useEffect(() => {
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const isHub = presence.source === "mooncellar_hub";
  const sourceLabel =
    presence.source === "steam"
      ? "Steam"
      : presence.client || "MoonCellarHub";
  const elapsed = nowMs !== null ? formatElapsed(presence.startedAt, nowMs) : "";
  const isInternal = Boolean(presence.gameSlug);
  const hasAction = isInternal || Boolean(presence.externalUrl);
  const href = isInternal
    ? `/games/${presence.gameSlug}`
    : presence.externalUrl || "#";

  const subtitleParts = [
    presence.gameReleaseYear ? String(presence.gameReleaseYear) : null,
    presence.gameGenre || null,
  ].filter(Boolean);

  const stats = presence.userStats;
  const statusKey = stats?.isMastered ? "mastered" : stats?.status;
  const statusLabel = stats?.isMastered
    ? "Mastered"
    : stats?.status
      ? STATUS_LABELS[stats.status] ?? stats.status
      : null;

  const hasFacts = Boolean(
    statusLabel ||
      (stats?.playtimeHours && stats.playtimeHours > 0) ||
      (stats?.achievementsTotal && stats.achievementsTotal > 0)
  );

  const content = (
    <>
      {presence.gameBanner && !bannerFailed && (
        <div className={styles.bg} aria-hidden="true">
          <Image
            src={presence.gameBanner}
            alt=""
            fill
            sizes="100vw"
            className={styles.bgImage}
            onError={() => setBannerFailed(true)}
          />
        </div>
      )}
      <div className={styles.cover}>
        {presence.gameCover && !coverFailed ? (
          <Image
            src={presence.gameCover}
            alt={presence.gameName}
            width={96}
            height={128}
            className={styles.coverImage}
            onError={() => setCoverFailed(true)}
          />
        ) : (
          <SvgGames size="20" style={{ color: "inherit" }} />
        )}
      </div>
      <div className={styles.body}>
        <div className={styles.meta}>
          <span className={styles.status}>
            <span className={styles.liveDot} aria-hidden="true" />
            Playing now
          </span>
          <span
            className={classNames(styles.source, isHub && styles["source--hub"])}
          >
            {presence.source === "steam" ? (
              <SvgSteam size="12" style={{ color: "inherit" }} />
            ) : (
              <SvgMoon size="12" style={{ color: "inherit" }} />
            )}
            {sourceLabel}
          </span>
          {elapsed && (
            <span className={styles.duration}>
              <SvgClock size="12" style={{ color: "inherit" }} />
              {elapsed}
            </span>
          )}
          {!isInternal && <span>Not in catalogue</span>}
        </div>
        <div className={styles.titleRow}>
          <span className={styles.title}>{presence.gameName}</span>
          {subtitleParts.length > 0 && (
            <span className={styles.subtitle}>{subtitleParts.join(" · ")}</span>
          )}
        </div>
        {presence.details && (
          <span className={styles.details}>{presence.details}</span>
        )}
        {hasFacts && (
          <div className={styles.facts}>
            {statusLabel && statusKey && (
              <span className={styles.fact}>
                <span
                  className={classNames(
                    styles.statusDot,
                    styles[`statusDot--${statusKey}`]
                  )}
                  aria-hidden="true"
                />
                {statusLabel}
              </span>
            )}
            {stats?.playtimeHours !== undefined && stats.playtimeHours > 0 && (
              <span className={classNames(styles.fact, styles["fact--muted"])}>
                {formatHours(stats.playtimeHours)} total
              </span>
            )}
            {stats?.achievementsTotal !== undefined &&
              stats.achievementsTotal > 0 && (
                <span
                  className={classNames(styles.fact, styles["fact--muted"])}
                >
                  <SvgTrophy size="12" style={{ color: "inherit" }} />
                  {stats.achievementsUnlocked ?? 0} / {stats.achievementsTotal}{" "}
                  achievements
                </span>
              )}
          </div>
        )}
      </div>
      {hasAction && (
        <div className={styles.side}>
          <span className={styles.action}>
            {isInternal ? (
              "Open game"
            ) : (
              <>
                Steam
                <SvgOpenWindow size="12" style={{ color: "inherit" }} />
              </>
            )}
          </span>
        </div>
      )}
    </>
  );

  const bannerClassName = classNames(
    styles.banner,
    isHub && styles["banner--hub"]
  );

  if (isInternal) {
    return (
      <Link href={href} className={bannerClassName}>
        {content}
      </Link>
    );
  }

  if (presence.externalUrl) {
    return (
      <a
        href={presence.externalUrl}
        target="_blank"
        rel="noreferrer"
        className={bannerClassName}
      >
        {content}
      </a>
    );
  }

  return <div className={bannerClassName}>{content}</div>;
};
