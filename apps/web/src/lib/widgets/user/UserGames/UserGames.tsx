import { FC, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useDebounce } from "use-debounce";
import classNames from "classnames";
import { IGameResponse, IPlaythrough, IUserRating } from "@mooncellar/schemas";
import { SortType } from "@/src/lib/shared/types/sort.type";
import { CategoriesFilterType } from "@/src/lib/shared/types/user.type";
import { useMinimumLoading } from "@/src/lib/shared/hooks/useMinimumLoading";
import { Pagination } from "@/src/lib/shared/ui/Pagination";
import { commonUtils } from "@/src/lib/shared/utils/common.utils";
import { DRAWER_TRIGGER_ATTRIBUTE, drawer } from "@/src/lib/shared/ui/Drawer";
import { GamePlaysInfo } from "@/src/lib/entities/game/ui/GamePlaysInfo";
import { GamesCards } from "@/src/lib/widgets/game/GamesCards";
import { takeUserGames } from "@/src/lib/shared/constants/games.const";
import { Input } from "@/src/lib/shared/ui/Input";
import { Button, ButtonColor } from "@/src/lib/shared/ui/Button";
import { ScoreValue } from "@/src/lib/shared/ui/ScoreValue";
import { StatusBadge } from "@/src/lib/shared/ui/StatusBadge";
import { SvgComment, SvgGrid, SvgListBullet } from "@/src/lib/shared/ui/svg";
import { EmptyState } from "@/src/lib/shared/ui/EmptyState";
import {
  ISortControlOption,
  ISortOrder,
  SortControl,
} from "@/src/lib/shared/ui/SortControl";
import { useGamesByIdsQuery } from "@/src/lib/entities/game/api/game.queries";
import { Tabs } from "@/src/lib/shared/ui/Tabs";
import { Scrollbar } from "@/src/lib/shared/ui/Scrollbar";
import { useCommonStore } from "@/src/lib/shared/store/common.store";
import {
  profileTabLabels,
  userListCategories,
} from "@/src/lib/shared/constants/user.const";
import { getProfileHref } from "@/src/lib/shared/utils/links.utils";
import {
  getLatestNotePreview,
  getPrimaryPlaythrough,
  getTotalPlaythroughHours,
  matchesGameList,
} from "./user-games.utils";
import { UserGamesRow, UserGamesRowsSkeleton } from "./UserGamesRow";
import styles from "./UserGames.module.scss";

type ViewMode = "cards" | "rows";

const MIN_SEARCH_LENGTH = 2;
const VIEW_STORAGE_KEY = "mooncellar:profile-games-view";
const GAMES_TABS: CategoriesFilterType[] = ["all", ...userListCategories];
const GAMES_TABS_SCROLL_ID = "user-games-tabs";

const GAME_SORT_OPTIONS: ISortControlOption<SortType>[] = [
  { value: SortType.DATE_ADDED, label: "Date added" },
  { value: SortType.RATING, label: "Rating" },
  { value: SortType.PLAYTHROUGHS, label: "Playthroughs" },
  { value: SortType.COMMENTS, label: "Comments" },
];

const formatCount = new Intl.NumberFormat("en-US").format;

interface UserGamesProps {
  playthroughs: IPlaythrough[];
  ratings: IUserRating[];
  list: CategoriesFilterType;
  userName: string;
}

export const UserGames: FC<UserGamesProps> = ({
  playthroughs,
  ratings,
  list,
  userName,
}) => {
  const [selectedSort, setSelectedSort] = useState<SortType>(
    SortType.DATE_ADDED
  );
  const [sortOrder, setSortOrder] = useState<ISortOrder>("desc");
  const [viewMode, setViewMode] = useState<ViewMode>("cards");
  const [onlyWithNotes, setOnlyWithNotes] = useState(false);

  const query = useSearchParams();
  const page = Number(query.get("page"));
  const { systems } = useCommonStore();

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(VIEW_STORAGE_KEY);
      if (saved === "cards" || saved === "rows") {
        setViewMode(saved);
      }
    } catch {}
  }, []);

  const handleViewChange = useCallback((next: ViewMode) => {
    setViewMode(next);
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {}
  }, []);

  const getPlatformName = useCallback(
    (platformId?: string) =>
      platformId
        ? systems?.find((platform) => platform._id === platformId)?.name
        : undefined,
    [systems]
  );

  const openPlaysDrawer = useCallback(
    (game: IGameResponse, gamePlaythroughs: IPlaythrough[]) => {
      drawer.open(<GamePlaysInfo playthroughs={gamePlaythroughs} />, {
        title: game.name,
      });
    },
    []
  );

  const parsedGamesRatings = useMemo(() => {
    const map: Record<string, number | null> = {};

    ratings?.forEach((rating) => {
      map[rating.gameId] = rating.rating;
    });

    return map;
  }, [ratings]);

  const playthroughsByGame = useMemo(() => {
    const map = new Map<string, IPlaythrough[]>();

    playthroughs?.forEach((play) => {
      if (!play.gameId) return;
      const listForGame = map.get(play.gameId);
      if (listForGame) listForGame.push(play);
      else map.set(play.gameId, [play]);
    });

    return map;
  }, [playthroughs]);

  const gameIdsByTab = useMemo(() => {
    const ids: Partial<Record<CategoriesFilterType, Set<string>>> = {
      all: new Set(),
    };

    playthroughs?.forEach((play) => {
      if (!play.gameId) return;
      const category = play.isMastered ? "mastered" : play.category;
      (ids[category] ??= new Set()).add(play.gameId);
      ids.all?.add(play.gameId);
    });

    return ids;
  }, [playthroughs]);

  useEffect(() => {
    const row = document.getElementById(GAMES_TABS_SCROLL_ID);
    const tab = row?.querySelector(
      `a[href="${getProfileHref(userName, list)}"]`
    );
    if (!row || !tab) return;

    const rowRect = row.getBoundingClientRect();
    const tabRect = tab.getBoundingClientRect();
    row.scrollLeft +=
      tabRect.left - rowRect.left - (rowRect.width - tabRect.width) / 2;
  }, [list, userName]);

  const commentsCountByGame = useMemo(() => {
    return playthroughs?.reduce((res: { [key: string]: number }, play) => {
      if (play.comment?.trim()) res[play.gameId] = (res[play.gameId] || 0) + 1;
      return res;
    }, {});
  }, [playthroughs]);

  const statusDistribution = useMemo(() => {
    const parts = userListCategories
      .map((status) => ({
        status,
        count: gameIdsByTab[status]?.size ?? 0,
      }))
      .filter((part) => part.count > 0);
    const totalCount = parts.reduce((sum, part) => sum + part.count, 0);
    return { parts, totalCount };
  }, [gameIdsByTab]);

  const gameIds = useMemo(() => {
    const latestByGame = new Map<string, IPlaythrough>();

    playthroughs?.forEach((play) => {
      if (!play.gameId || !matchesGameList(play, list)) return;

      const existing = latestByGame.get(play.gameId);

      if (
        !existing ||
        new Date(existing.updatedAt).getTime() <
          new Date(play.updatedAt).getTime()
      ) {
        latestByGame.set(play.gameId, play);
      }
    });

    const plays = [...latestByGame.values()].filter(
      (play) => !onlyWithNotes || (commentsCountByGame[play.gameId] || 0) > 0
    );

    switch (selectedSort) {
      case SortType.RATING:
        plays.sort((a, b) => {
          const ratingA = parsedGamesRatings[a.gameId] || 0;
          const ratingB = parsedGamesRatings[b.gameId] || 0;

          if (!ratingB || !ratingA) return ratingA < ratingB ? 1 : -1;

          return sortOrder === "asc" ? ratingA - ratingB : ratingB - ratingA;
        });
        break;
      case SortType.DATE_ADDED:
        plays.sort((a, b) => {
          const dateA = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
          const dateB = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;

          return sortOrder === "asc" ? dateA - dateB : dateB - dateA;
        });
        break;
      case SortType.PLAYTHROUGHS:
        plays.sort((a, b) => {
          const countA = playthroughsByGame.get(a.gameId)?.length || 0;
          const countB = playthroughsByGame.get(b.gameId)?.length || 0;

          return sortOrder === "asc" ? countA - countB : countB - countA;
        });
        break;
      case SortType.COMMENTS:
        plays.sort((a, b) => {
          const countA = commentsCountByGame[a.gameId] || 0;
          const countB = commentsCountByGame[b.gameId] || 0;

          return sortOrder === "asc" ? countA - countB : countB - countA;
        });
        break;
    }

    return plays.map((play) => play.gameId);
  }, [
    commentsCountByGame,
    list,
    onlyWithNotes,
    parsedGamesRatings,
    playthroughs,
    playthroughsByGame,
    selectedSort,
    sortOrder,
  ]);

  const listSummary = useMemo(() => {
    const scopedIds = gameIdsByTab[list] ?? new Set<string>();
    const totalGames = scopedIds.size;
    let totalHours = 0;
    let ratedCount = 0;
    let ratingSum = 0;

    playthroughs?.forEach((play) => {
      if (!play.gameId || !matchesGameList(play, list)) return;
      if (play.time && play.time > 0) totalHours += play.time;
    });

    scopedIds.forEach((gameId) => {
      const value = parsedGamesRatings[gameId];
      if (value) {
        ratedCount += 1;
        ratingSum += value;
      }
    });

    const completedCount =
      (gameIdsByTab.completed?.size ?? 0) + (gameIdsByTab.mastered?.size ?? 0);
    const masteredCount = gameIdsByTab.mastered?.size ?? 0;

    return {
      totalGames,
      completedCount,
      masteredCount,
      totalHours: Math.round(totalHours),
      averageRating:
        ratedCount > 0 ? (ratingSum / ratedCount).toFixed(1) : null,
    };
  }, [gameIdsByTab, list, parsedGamesRatings, playthroughs]);

  const [searchQuery, setSearchQuery] = useState("");
  const normalizedSearch = searchQuery.trim();
  const [debouncedSearch] = useDebounce(normalizedSearch, 500);
  const isSearchActive = debouncedSearch.length >= MIN_SEARCH_LENGTH;

  const {
    data: searchedGames = [],
    isLoading: isSearchLoading,
    isFetching: isSearching,
  } = useGamesByIdsQuery(gameIds, debouncedSearch, isSearchActive);

  const visibleIds = useMemo(
    () => (isSearchActive ? searchedGames.map((game) => game._id) : gameIds),
    [isSearchActive, searchedGames, gameIds]
  );

  const total = visibleIds.length;
  const totalPages = Math.max(1, Math.ceil(total / takeUserGames));
  const currentPage = Math.min(page || 1, totalPages);

  const pageGameIds = useMemo(
    () =>
      visibleIds.slice(
        (currentPage - 1) * takeUserGames,
        currentPage * takeUserGames
      ),
    [visibleIds, currentPage]
  );

  const {
    data: pageGames = [],
    isLoading: isPageLoading,
    isFetching: isPageFetching,
  } = useGamesByIdsQuery(pageGameIds, undefined, !isSearchActive);

  const games = useMemo(
    () =>
      isSearchActive
        ? searchedGames.slice(
            (currentPage - 1) * takeUserGames,
            currentPage * takeUserGames
          )
        : pageGames,
    [isSearchActive, searchedGames, pageGames, currentPage]
  );

  const isLoading = useMinimumLoading(
    isSearchActive ? isSearchLoading : isPageLoading
  );
  const isFetching = isSearchActive ? isSearching : isPageFetching;

  const header = (
    <div className={styles.games__header}>
      <Scrollbar
        id={GAMES_TABS_SCROLL_ID}
        isHorizontal
        type="absolute"
        contentStyle={{ paddingInline: 0 }}
      >
        <Tabs
          isFit
          ariaLabel="Game categories"
          mobileMenuTitle="Games"
          contents={GAMES_TABS.map((tab) => ({
            tabName: profileTabLabels[tab],
            count: gameIdsByTab[tab]?.size ?? 0,
            tabLink: getProfileHref(userName, tab),
            prefix:
              tab === "all" ? undefined : (
                <span
                  className={styles.games__tabDot}
                  style={{ backgroundColor: `var(--game-${tab}-color)` }}
                  aria-hidden="true"
                />
              ),
          }))}
          defaultTabIndex={GAMES_TABS.indexOf(list)}
          isUseDefaultIndex
        />
      </Scrollbar>

      {statusDistribution.totalCount > 0 && (
        <div className={styles.games__overview}>
          <div
            className={styles.games__statusBar}
            role="img"
            aria-label={statusDistribution.parts
              .map(
                (part) =>
                  `${formatCount(part.count)} ${profileTabLabels[part.status]}`
              )
              .join(", ")}
          >
            {statusDistribution.parts.map((part) => (
              <span
                key={part.status}
                className={classNames(styles.games__statusSeg, {
                  [styles.games__statusSeg_dim]:
                    list !== "all" && part.status !== list,
                })}
                style={{
                  flexGrow: part.count / statusDistribution.totalCount,
                  backgroundColor: `var(--game-${part.status}-color)`,
                }}
              />
            ))}
          </div>

          <div className={styles.games__summary}>
            <span className={styles.games__summaryStats}>
              <strong>{formatCount(listSummary.totalGames)}</strong>{" "}
              {commonUtils.addLastS("game", listSummary.totalGames)}
              {list === "all" && listSummary.completedCount > 0 && (
                <>
                  {" · "}
                  <strong>
                    {formatCount(listSummary.completedCount)}
                  </strong>{" "}
                  finished
                  {listSummary.masteredCount > 0
                    ? ` (${formatCount(listSummary.masteredCount)} mastered)`
                    : ""}
                </>
              )}
              {listSummary.totalHours > 0 && (
                <>
                  {" · "}
                  <strong>{formatCount(listSummary.totalHours)} h</strong>{" "}
                  logged
                </>
              )}
            </span>

            {listSummary.averageRating && (
              <span className={styles.games__summaryScore}>
                Average score{" "}
                <ScoreValue value={listSummary.averageRating} size="inline" />
              </span>
            )}
          </div>
        </div>
      )}

      <div className={styles.games__toolbar}>
        <div className={styles.games__search}>
          <Input
            placeholder="Search by name"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <div className={styles.games__controls}>
          <Button
            type="button"
            color={ButtonColor.DEFAULT}
            active={onlyWithNotes}
            aria-pressed={onlyWithNotes}
            className={styles.games__notesFilter}
            onClick={() => setOnlyWithNotes((prev) => !prev)}
          >
            <SvgComment size="16" className={styles.games__comment} />
            With notes
          </Button>
          <SortControl
            className={styles.games__sort}
            options={GAME_SORT_OPTIONS}
            sortBy={selectedSort}
            sortOrder={sortOrder}
            onChange={(nextSort, nextOrder) => {
              setSelectedSort(nextSort ?? selectedSort);
              setSortOrder(nextOrder);
            }}
          />
          <Tabs
            theme="segmented"
            ariaLabel="View mode"
            defaultTabIndex={viewMode === "rows" ? 1 : 0}
            isUseDefaultIndex
            contents={[
              {
                tabName: "Cards",
                prefix: <SvgGrid size="16" />,
                onTabClick: () => handleViewChange("cards"),
              },
              {
                tabName: "Rows",
                prefix: <SvgListBullet size="16" />,
                onTabClick: () => handleViewChange("rows"),
              },
            ]}
          />
        </div>
      </div>
    </div>
  );

  if (isLoading) {
    return (
      <>
        {header}
        {viewMode === "rows" ? (
          <UserGamesRowsSkeleton count={pageGameIds.length || 8} />
        ) : (
          <GamesCards
            isLoading
            skeletonCount={pageGameIds.length || 10}
            gameClassName={styles.games__game}
            isWithoutScroll
            columns={5}
          />
        )}
      </>
    );
  }

  if (!pageGameIds.length) {
    const emptyTitle = isSearchActive
      ? "Nothing found"
      : onlyWithNotes
        ? "No notes yet"
        : "List is empty";
    const emptyDescription = isSearchActive
      ? `No games match "${debouncedSearch}"`
      : onlyWithNotes
        ? "There are no games with playthrough notes in this list"
        : "There are no games in this list yet";

    return (
      <>
        {header}
        <EmptyState title={emptyTitle} description={emptyDescription} />
      </>
    );
  }

  return (
    <>
      {header}
      {viewMode === "rows" ? (
        <div className={styles.games__rows}>
          {games.map((game) => (
            <UserGamesRow
              key={game._id}
              game={game}
              playthroughs={playthroughsByGame.get(game._id) ?? []}
              rating={parsedGamesRatings?.[game._id]}
              list={list}
              getPlatformName={getPlatformName}
              onOpenPlays={openPlaysDrawer}
            />
          ))}
        </div>
      ) : (
        <GamesCards
          games={games}
          gameClassName={styles.games__game}
          isWithoutScroll
          columns={5}
          additionalGameNode={(game) => {
            const rating = parsedGamesRatings?.[game._id];
            const gamePlaythroughs = playthroughsByGame.get(game._id) ?? [];
            const primary = getPrimaryPlaythrough(gamePlaythroughs, list);
            const totalHours = getTotalPlaythroughHours(gamePlaythroughs);
            const notePreview = getLatestNotePreview(gamePlaythroughs, list);
            const platformName = getPlatformName(primary?.platformId);

            const hidePlaysAction =
              gamePlaythroughs.length === 1 &&
              !notePreview &&
              (gamePlaythroughs[0].category === "wishlist" ||
                gamePlaythroughs[0].category === "playing");

            return (
              <div className={styles.games__cardMeta}>
                <div className={styles.games__cardTop}>
                  {rating ? (
                    <ScoreValue value={rating} size="inline" />
                  ) : (
                    <span className={styles.games__unrated}>Unrated</span>
                  )}
                  {list === "all" && primary ? (
                    <StatusBadge
                      status={primary.isMastered ? "mastered" : primary.category}
                    />
                  ) : platformName ? (
                    <span className={styles.games__cardPlatform}>
                      {platformName}
                    </span>
                  ) : null}
                </div>

                <p className={styles.games__title}>{game.name}</p>

                {!hidePlaysAction && gamePlaythroughs.length > 0 && (
                  <Button
                    type="button"
                    color={ButtonColor.DEFAULT}
                    compact
                    className={styles.games__plays}
                    {...{ [DRAWER_TRIGGER_ATTRIBUTE]: "" }}
                    onClick={() => openPlaysDrawer(game, gamePlaythroughs)}
                  >
                    <span className={styles.games__playsLabel}>
                      {gamePlaythroughs.length}{" "}
                      {commonUtils.addLastS("play", gamePlaythroughs.length)}
                      {totalHours > 0 ? ` · ${totalHours} h` : ""}
                    </span>
                    {notePreview && (
                      <span className={styles.games__playsNotes}>
                        <SvgComment
                          size="12"
                          className={styles.games__comment}
                        />
                        {notePreview.extraNotes > 0 && (
                          <span>+{notePreview.extraNotes}</span>
                        )}
                      </span>
                    )}
                  </Button>
                )}
              </div>
            );
          }}
        />
      )}
      <Pagination
        take={takeUserGames}
        total={total}
        isFixed
        isDisabled={isFetching}
      />
    </>
  );
};
