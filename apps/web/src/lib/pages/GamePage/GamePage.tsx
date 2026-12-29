"use client";

import { FC, useEffect, useRef } from "react";
import styles from "./GamePage.module.scss";
import { BGImage } from "@/src/lib/shared/ui/BGImage";
import {
  ICustomList,
  IGameDefinitionInfo,
  IGameResponse,
  IGameStats,
  IPlaythroughMinimal,
  IRelatedGamesResponse,
  IReviewsResponse,
} from "@mooncellar/schemas";
import { useHideAdult } from "@/src/lib/shared/hooks/useHideAdult";
import { isAdultGame } from "@/src/lib/shared/utils/adult.utils";
import { GameAdminControls } from "@/src/lib/features/game/ui/GameAdminControls";
import {
  IPlaythroughInitialDraft,
  PLAYTHROUGH_MODAL_ID,
  PlaythroughModal,
} from "@/src/lib/features/game/ui/PlaythroughModal";
import { useAuthStore } from "@/src/lib/shared/store/auth.store";
import { modal } from "@/src/lib/shared/ui/Modal";
import { GameHero } from "@/src/lib/widgets/game/GameHero";
import { GameOverview } from "@/src/lib/entities/game/ui/GameOverview";
import { GameScoreColumn } from "@/src/lib/widgets/game/GameScoreColumn";
import { GameLinksPanel } from "@/src/lib/widgets/game/GameLinksPanel";
import { GameFriendsStatus } from "@/src/lib/features/game/ui/GameFriendsStatus";
import { GameMedia } from "@/src/lib/entities/game/ui/GameMedia";
import { GameDetails } from "@/src/lib/entities/game/ui/GameDetails";
import { GameReleaseDates } from "@/src/lib/entities/game/ui/GameReleaseDates";
import { GameMultiplayer } from "@/src/lib/entities/game/ui/GameMultiplayer";
import { GameCharacters } from "@/src/lib/widgets/game/GameCharacters";
import { GameRelated } from "@/src/lib/widgets/game/GameRelated";
import { GameLists } from "@/src/lib/widgets/game/GameLists";
import { GameCommunity } from "@/src/lib/widgets/game/GameCommunity";
import { ContentUnavailable } from "@/src/lib/shared/ui/ContentUnavailable";
import { AdultGateLoading } from "@/src/lib/shared/ui/AdultConsent";
import { useAdultContentState } from "@/src/lib/shared/hooks/useAdultContentState";
import { IPortGameAchievements } from "@/src/lib/entities/port-achievement/model";

interface IGamePageProps {
  game: IGameResponse;
  stats?: IGameStats;
  reviews?: IReviewsResponse;
  related?: IRelatedGamesResponse;
  portAchievements?: IPortGameAchievements;
  port?: IGameDefinitionInfo;
  lists?: ICustomList[];
}

const VALID_PLAYTHROUGH_CATEGORIES: ReadonlySet<
  IPlaythroughMinimal["category"]
> = new Set([
  "completed",
  "wishlist",
  "dropped",
  "playing",
  "backlog",
  "played",
]);

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const GamePage: FC<IGamePageProps> = ({
  game,
  stats,
  reviews,
  related,
  portAchievements,
  port,
  lists = [],
}) => {
  const hideAdult = useHideAdult();
  const adultState = useAdultContentState();
  const profile = useAuthStore((s) => s.profile);
  const didOpenPlaythroughRef = useRef(false);
  const isAdult = isAdultGame(game);
  const hideMedia = hideAdult && isAdult;

  useEffect(() => {
    if (
      didOpenPlaythroughRef.current ||
      !profile?._id ||
      !game._id ||
      (isAdult && (adultState === "pending" || adultState === "hidden"))
    ) {
      return;
    }

    const params = new URLSearchParams(window.location.search);
    if (params.get("playthrough") !== "new") return;

    const rawCategory = params.get("category") as
      | IPlaythroughMinimal["category"]
      | null;
    const rawDate = params.get("date");
    const rawTime = params.get("time");
    const rawPlatformId = params.get("platformId");
    const rawPlatform = params.get("platform");

    const initialDraft: IPlaythroughInitialDraft = {};
    if (rawCategory && VALID_PLAYTHROUGH_CATEGORIES.has(rawCategory)) {
      initialDraft.category = rawCategory;
    }
    if (rawDate && ISO_DATE_RE.test(rawDate)) {
      initialDraft.date = rawDate;
    }
    if (rawTime !== null && rawTime.trim() !== "") {
      const parsedTime = Number(rawTime);
      if (Number.isFinite(parsedTime) && parsedTime >= 0) {
        initialDraft.time = parsedTime;
      }
    }
    if (rawPlatformId && rawPlatformId.trim()) {
      initialDraft.platformId = rawPlatformId.trim();
    }
    if (rawPlatform && rawPlatform.trim()) {
      initialDraft.platform = rawPlatform.trim();
    }

    didOpenPlaythroughRef.current = true;

    params.delete("playthrough");
    params.delete("category");
    params.delete("date");
    params.delete("time");
    params.delete("platformId");
    params.delete("platform");
    const nextSearch = params.toString();
    const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
    window.history.replaceState(null, "", nextUrl);

    modal.open(
      <PlaythroughModal
        game={game}
        userId={profile._id}
        initialDraft={initialDraft}
      />,
      {
        id: PLAYTHROUGH_MODAL_ID,
        isResizable: true,
      }
    );
  }, [adultState, game, isAdult, profile?._id]);

  if (isAdult && adultState === "pending") return <AdultGateLoading />;
  if (isAdult && adultState === "hidden") return <ContentUnavailable />;

  return (
    <div className={styles.page}>
      <BGImage game={game} />
      <GameHero game={game} stats={stats} port={port} />
      <div className={styles.page__overview}>
        <div className={styles.page__stack}>
          <GameOverview game={game} />
          <GameLinksPanel game={game} className={styles.page__links} />
        </div>
        <div className={`${styles.page__stack} ${styles.page__sidebar}`}>
          <GameScoreColumn game={game} portAchievements={portAchievements} />
          <GameFriendsStatus gameId={game._id} />
        </div>
      </div>
      {!hideMedia && <GameMedia game={game} />}
      {!hideMedia && (
        <GameCharacters characters={game.characters} gameId={game._id} />
      )}
      <GameDetails game={game} />
      <GameRelated game={game} related={related} />
      <GameLists lists={lists} />
      <GameCommunity game={game} initialReviews={reviews} />
      <div className={styles.page__columns}>
        <GameReleaseDates game={game} className={styles.page__column} />
        <GameMultiplayer game={game} className={styles.page__column} />
      </div>
      <GameAdminControls key={game._id} game={game} />
    </div>
  );
};
