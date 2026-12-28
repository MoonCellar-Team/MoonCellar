import { FC } from "react";
import Link from "next/link";
import classNames from "classnames";
import { IGameResponse, IPlaythrough } from "@mooncellar/schemas";
import { CategoriesFilterType } from "@/src/lib/shared/types/user.type";
import { GameCoverImage } from "@/src/lib/entities/game/ui/GameCoverImage";
import { Cover } from "@/src/lib/shared/ui/Cover";
import { StatusBadge, StatusDetails } from "@/src/lib/shared/ui/StatusBadge";
import { ScoreValue } from "@/src/lib/shared/ui/ScoreValue";
import { Button, ButtonColor } from "@/src/lib/shared/ui/Button";
import { SvgComment } from "@/src/lib/shared/ui/svg";
import { Skeleton } from "@/src/lib/shared/ui/Skeleton";
import { DRAWER_TRIGGER_ATTRIBUTE } from "@/src/lib/shared/ui/Drawer";
import { useHideAdult } from "@/src/lib/shared/hooks/useHideAdult";
import { isAdultGame } from "@/src/lib/shared/utils/adult.utils";
import { commonUtils } from "@/src/lib/shared/utils/common.utils";
import {
  getLatestNotePreview,
  getPrimaryPlaythrough,
  getTotalPlaythroughHours,
} from "./user-games.utils";
import styles from "./UserGames.module.scss";

interface IUserGamesRowProps {
  game: IGameResponse;
  playthroughs: IPlaythrough[];
  rating?: number | null;
  list: CategoriesFilterType;
  getPlatformName: (platformId?: string) => string | undefined;
  onOpenPlays: (game: IGameResponse, playthroughs: IPlaythrough[]) => void;
}

export const UserGamesRow: FC<IUserGamesRowProps> = ({
  game,
  playthroughs,
  rating,
  list,
  getPlatformName,
  onOpenPlays,
}) => {
  const hideAdult = useHideAdult();
  const hideMedia = hideAdult && isAdultGame(game);

  const primary = getPrimaryPlaythrough(playthroughs, list);
  const totalHours = getTotalPlaythroughHours(playthroughs);
  const notePreview = getLatestNotePreview(playthroughs, list);

  const hidePlaysAction =
    playthroughs.length === 1 &&
    !notePreview &&
    (playthroughs[0].category === "wishlist" ||
      playthroughs[0].category === "playing");

  const platformName = getPlatformName(primary?.platformId);
  const dateLabel = primary?.date
    ? commonUtils.formatDate(primary.date)
    : undefined;

  const gameHref = `/games/${game.slug}`;

  return (
    <div className={styles.games__row}>
      <Link
        href={gameHref}
        prefetch={false}
        className={styles.games__rowCover}
        aria-label={game.name}
      >
        {hideMedia ? (
          <Cover isWithoutText />
        ) : (
          <GameCoverImage game={game} sizes="44px" />
        )}
      </Link>

      <div className={styles.games__rowMain}>
        <div className={styles.games__rowTop}>
          <Link
            href={gameHref}
            prefetch={false}
            className={styles.games__rowTitle}
          >
            {game.name}
          </Link>
          {primary && <StatusBadge status={primary.category} />}
          {primary?.isMastered && <StatusBadge status="mastered" />}
          <StatusDetails
            items={[
              platformName,
              totalHours > 0 && `${totalHours} h`,
              dateLabel,
            ]}
          />
        </div>

        {notePreview && (
          <button
            type="button"
            className={classNames(styles.games__rowNote, {
              [styles.games__rowNote_muted]: notePreview.isMuted,
            })}
            {...{ [DRAWER_TRIGGER_ATTRIBUTE]: "" }}
            onClick={() => onOpenPlays(game, playthroughs)}
          >
            <SvgComment size="12" className={styles.games__comment} />
            <span className={styles.games__rowNoteText}>
              {notePreview.text}
            </span>
            {notePreview.extraNotes > 0 && (
              <span className={styles.games__rowNoteExtra}>
                +{notePreview.extraNotes}
              </span>
            )}
          </button>
        )}
      </div>

      <div className={styles.games__rowPlays}>
        {!hidePlaysAction && playthroughs.length > 0 && (
          <Button
            type="button"
            color={ButtonColor.DEFAULT}
            compact
            {...{ [DRAWER_TRIGGER_ATTRIBUTE]: "" }}
            onClick={() => onOpenPlays(game, playthroughs)}
          >
            {playthroughs.length}{" "}
            {commonUtils.addLastS("play", playthroughs.length)}
          </Button>
        )}
      </div>

      <div className={styles.games__rowScore}>
        {rating ? (
          <ScoreValue value={rating} />
        ) : (
          <span className={styles.games__unrated}>Unrated</span>
        )}
      </div>
    </div>
  );
};

interface IUserGamesRowsSkeletonProps {
  count?: number;
}

export const UserGamesRowsSkeleton: FC<IUserGamesRowsSkeletonProps> = ({
  count = 8,
}) => (
  <div className={styles.games__rows} role="status" aria-label="Loading">
    {Array.from({ length: count }, (_, index) => (
      <div key={index} className={styles.games__row}>
        <Skeleton
          className={styles.games__rowCover}
          width="var(--list-row-cover-width)"
          aspectRatio="var(--cover-ratio)"
          radius="var(--radius-x2)"
        />
        <div className={styles.games__rowMain}>
          <Skeleton shape="text" width="46%" />
          <Skeleton shape="text" width="68%" />
        </div>
        <div className={styles.games__rowPlays}>
          <Skeleton width="60px" height="22px" radius="var(--radius-button)" />
        </div>
        <div className={styles.games__rowScore}>
          <Skeleton shape="text" width="44px" />
        </div>
      </div>
    ))}
  </div>
);
