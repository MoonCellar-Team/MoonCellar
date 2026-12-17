import { SortType } from "@/src/lib/shared/types/sort.type";
import { CategoriesFilterType } from "@/src/lib/shared/types/user.type";
import { useMinimumLoading } from "@/src/lib/shared/hooks/useMinimumLoading";
import { Pagination } from "@/src/lib/shared/ui/Pagination";
import { FC, useEffect, useMemo, useState } from "react";
import { useDebounce } from "use-debounce";
import styles from "./UserGames.module.scss";
import { useSearchParams } from "next/navigation";
import { IPlaythrough, IUserRating } from "@mooncellar/schemas";
import { commonUtils } from "@/src/lib/shared/utils/common.utils";
import { DRAWER_TRIGGER_ATTRIBUTE, drawer } from "@/src/lib/shared/ui/Drawer";
import { GamePlaysInfo } from "@/src/lib/entities/game/ui/GamePlaysInfo";
import { GamesCards } from "@/src/lib/widgets/game/GamesCards";
import { takeUserGames } from "@/src/lib/shared/constants/games.const";
import { Box } from "@/src/lib/shared/ui/Box";
import { Input } from "@/src/lib/shared/ui/Input";
import { Button } from "@/src/lib/shared/ui/Button";
import { RatingStars } from "@/src/lib/shared/ui/RatingStars";
import { SvgComment } from "@/src/lib/shared/ui/svg";
import { EmptyState } from "@/src/lib/shared/ui/EmptyState";
import {
  ISortControlOption,
  ISortOrder,
  SortControl,
} from "@/src/lib/shared/ui/SortControl";
import { useGamesByIdsQuery } from "@/src/lib/entities/game/api/game.queries";
import { Tabs } from "@/src/lib/shared/ui/Tabs";
import { Scrollbar } from "@/src/lib/shared/ui/Scrollbar";
import {
  profileTabLabels,
  userListCategories,
} from "@/src/lib/shared/constants/user.const";
import { getProfileHref } from "@/src/lib/shared/utils/links.utils";

const MIN_SEARCH_LENGTH = 2;

const GAMES_TABS: CategoriesFilterType[] = ["all", ...userListCategories];
const GAMES_TABS_SCROLL_ID = "user-games-tabs";

const GAME_SORT_OPTIONS: ISortControlOption<SortType>[] = [
  { value: SortType.DATE_ADDED, label: "Date added" },
  { value: SortType.RATING, label: "Rating" },
  { value: SortType.PLAYTHROUGHS, label: "Playthroughs" },
  { value: SortType.COMMENTS, label: "Comments" },
];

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
  const query = useSearchParams();
  const page = Number(query.get("page"));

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
      if (!!play.comment) res[play.gameId] = (res[play.gameId] || 0) + 1;
      return res;
    }, {});
  }, [playthroughs]);

  const gameIds = useMemo(() => {
    const latestByGame = new Map<string, IPlaythrough>();

    playthroughs?.forEach((play) => {
      if (!play.gameId) return;
      if (
        list !== "all" &&
        !(play.category === list && !play.isMastered) &&
        !(list === "mastered" && play.isMastered)
      ) {
        return;
      }

      const existing = latestByGame.get(play.gameId);

      if (
        !existing ||
        new Date(existing.updatedAt).getTime() <
          new Date(play.updatedAt).getTime()
      ) {
        latestByGame.set(play.gameId, play);
      }
    });

    const plays = [...latestByGame.values()];

    switch (selectedSort) {
      case SortType.RATING:
        plays?.sort((a, b) => {
          const ratingA = parsedGamesRatings[a.gameId] || 0;
          const ratingB = parsedGamesRatings[b.gameId] || 0;

          if (!ratingB || !ratingA) return ratingA < ratingB ? 1 : -1;

          return sortOrder === "asc" ? ratingA - ratingB : ratingB - ratingA;
        });
        break;
      case SortType.DATE_ADDED:
        plays?.sort((a, b) => {
          const dateA = !!a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
          const dateB = !!b.updatedAt ? new Date(b.updatedAt).getTime() : 0;

          return sortOrder === "asc" ? dateA - dateB : dateB - dateA;
        });
        break;
      case SortType.PLAYTHROUGHS:
        plays?.sort((a, b) => {
          const countA = playthroughsByGame.get(a.gameId)?.length || 0;
          const countB = playthroughsByGame.get(b.gameId)?.length || 0;

          return sortOrder === "asc" ? countA - countB : countB - countA;
        });
        break;
      case SortType.COMMENTS:
        plays?.sort((a, b) => {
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
    parsedGamesRatings,
    playthroughs,
    playthroughsByGame,
    selectedSort,
    sortOrder,
  ]);

  const currentPage = page || 1;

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

  const total = visibleIds.length;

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
          }))}
          defaultTabIndex={GAMES_TABS.indexOf(list)}
          isUseDefaultIndex
        />
      </Scrollbar>
      <div className={styles.games__toolbar}>
        <div className={styles.games__search}>
          <Input
            placeholder="Search by name"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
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
      </div>
    </div>
  );

  if (isLoading)
    return (
      <>
        {header}
        <GamesCards
          isLoading
          skeletonCount={pageGameIds.length || 10}
          gameClassName={styles.games__game}
          isWithoutScroll
          columns={5}
        />
      </>
    );

  if (!pageGameIds.length)
    return (
      <>
        {header}
        <EmptyState
          title={isSearchActive ? "Nothing found" : "List is empty"}
          description={
            isSearchActive
              ? `No games match "${debouncedSearch}"`
              : "There are no games in this list yet"
          }
        />
      </>
    );

  return (
    <>
      {header}
      <GamesCards
        games={games}
        gameClassName={styles.games__game}
        isWithoutScroll
        columns={5}
        additionalGameNode={(game) => {
          const rating = parsedGamesRatings?.[game._id];
          const gamePlaythroughs = playthroughsByGame.get(game._id) ?? [];
          const hasComment = gamePlaythroughs.some((play) => !!play.comment);
          const hideGamePlaysInfo =
            gamePlaythroughs.length === 1 &&
            (gamePlaythroughs[0].category === "wishlist" ||
              gamePlaythroughs[0].category === "playing");

          return (
            <Box
              wrapperStyle={{
                height: "fit-content",
                width: "90%",
                justifySelf: "center",
              }}
              classNameContent={styles.games__info}
              contentStyle={{ padding: "var(--padding-x2)" }}
            >
              {!!rating && (
                <RatingStars
                  rating={rating}
                  size="12"
                  className={styles.games__stars}
                />
              )}
              <p className={styles.games__title}>{game.name}</p>
              {!hideGamePlaysInfo && (
                <>
                  <Button
                    className={styles.games__plays}
                    {...{ [DRAWER_TRIGGER_ATTRIBUTE]: "" }}
                    onClick={() =>
                      drawer.open(
                        <GamePlaysInfo playthroughs={gamePlaythroughs} />,
                        { title: game.name }
                      )
                    }
                  >
                    <p>
                      {gamePlaythroughs.length}{" "}
                      {commonUtils.addLastS(
                        "Playthrough",
                        gamePlaythroughs.length
                      )}
                    </p>
                    {hasComment && (
                      <SvgComment size="12" className={styles.games__comment} />
                    )}
                  </Button>
                </>
              )}
            </Box>
          );
        }}
      />
      <Pagination
        take={takeUserGames}
        total={total}
        isFixed
        isDisabled={isFetching}
      />
    </>
  );
};
