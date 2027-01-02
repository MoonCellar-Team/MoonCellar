import { FC, useMemo } from "react";
import styles from "./UserNavigation.module.scss";
import { Box } from "@/src/lib/shared/ui/Box";
import { Button, ButtonColor } from "@/src/lib/shared/ui/Button";
import { Avatar } from "@/src/lib/shared/ui/Avatar";
import { IUser } from "@/src/lib/shared/types/auth.type";
import {
  FAVOURITE_CHARACTERS_TAB,
  FAVOURITE_GAMES_TAB,
  ACTIVITY_TAB,
  RETROACHIEVEMENTS_TAB,
  PORTS_TAB,
  STEAM_TAB,
  userListCategories,
} from "@/src/lib/shared/constants/user.const";
import { usePortPlayerGamesQuery } from "@/src/lib/entities/port-achievement/api";
import { useUserRaGamesQuery } from "@/src/lib/entities/user/api/user.queries";
import { SvgSettings } from "@/src/lib/shared/ui/svg";
import { getUserDisplayName, IPlaythrough } from "@mooncellar/schemas";
import { useAdvancedRouter } from "@/src/lib/shared/hooks/useAdvancedRouter";
import { useExpandStore } from "@/src/lib/shared/store/expand.store";
import {
  getProfileHref,
  getProfileTab,
} from "@/src/lib/shared/utils/links.utils";
import {
  useLikedListsQuery,
  useUserListsQuery,
} from "@/src/lib/entities/list/api";

export const UserNavigation: FC<{
  isAuthedUser: boolean;
  user: IUser;
  playthroughs: IPlaythrough[];
}> = ({ isAuthedUser, user, playthroughs }) => {
  const { pathname } = useAdvancedRouter();

  const { setExpanded } = useExpandStore();

  const currentList = getProfileTab(pathname, user.userName);

  const isGamesTab =
    userListCategories.some((category) => category === currentList) ||
    currentList === "all";

  const isProfileTab = pathname === getProfileHref(user.userName);
  const isReviewsTab = currentList === "reviews";
  const isListsTab = currentList === "lists";
  const isLikedTab = currentList === "liked";
  const isFavoritesTab = currentList === "favourites";
  const favoritesCount = user.favorites?.length ?? 0;
  const favoriteCharactersCount = user.favoriteCharacters?.length ?? 0;

  const { data: userLists = [] } = useUserListsQuery(user._id);
  const { data: likedLists = [] } = useLikedListsQuery(user._id);
  const { data: raGames = [] } = useUserRaGamesQuery(
    user._id,
    !!user.raUsername
  );

  const { data: portGames = [] } = usePortPlayerGamesQuery(user._id);

  const visibleLists = useMemo(
    () =>
      isAuthedUser ? userLists : userLists.filter((list) => !list.isPrivate),
    [isAuthedUser, userLists]
  );

  const closeMenu = () => setExpanded([]);

  const reviewsCount = playthroughs?.filter(
    (play) => !!play.comment && play.category !== "wishlist"
  ).length;

  const allPlaysCount = useMemo(
    () => new Set(playthroughs?.map((play) => play.gameId)).size,
    [playthroughs]
  );

  return (
    <div className={styles.panel}>
      <Box classNameContent={styles.identity}>
        <Button
          className={styles.btn}
          active={isProfileTab}
          color={ButtonColor.TRANSPARENT}
          href={getProfileHref(user.userName, "profile")}
          prefetch={false}
          onClick={closeMenu}
        >
          <div className={styles.profile}>
            <div className={styles.avatar}>
              <Avatar
                user={user}
                shape="rounded"
                isWithoutTooltip={true}
                isWithoutHover={true}
              />
            </div>
            <span className={styles.label}>{getUserDisplayName(user)}</span>
          </div>
        </Button>
        {isAuthedUser && (
          <Button
            color={ButtonColor.TRANSPARENT}
            active={currentList === "settings"}
            href={getProfileHref(user.userName, "settings")}
            prefetch={false}
            tooltip="Settings"
            isOnlyIcon
            onClick={closeMenu}
          >
            <SvgSettings size="20" />
          </Button>
        )}
      </Box>
      <Box>
        <Button
          className={styles.btn}
          active={isGamesTab}
          color={ButtonColor.TRANSPARENT}
          href={getProfileHref(user.userName, "playing")}
          prefetch={false}
          onClick={closeMenu}
        >
          <span className={styles.label}>Games</span>
          <span className={styles.count}>{allPlaysCount}</span>
        </Button>
        <Button
          className={styles.btn}
          active={isReviewsTab}
          color={ButtonColor.TRANSPARENT}
          href={getProfileHref(user.userName, "reviews")}
          prefetch={false}
          onClick={closeMenu}
        >
          <span className={styles.label}>Reviews</span>
          <span className={styles.count}>{reviewsCount}</span>
        </Button>
        {(isAuthedUser || !!favoritesCount || !!favoriteCharactersCount) && (
          <Button
            className={styles.btn}
            active={isFavoritesTab}
            color={ButtonColor.TRANSPARENT}
            href={getProfileHref(
              user.userName,
              !favoritesCount && favoriteCharactersCount
                ? FAVOURITE_CHARACTERS_TAB
                : FAVOURITE_GAMES_TAB
            )}
            prefetch={false}
            onClick={closeMenu}
          >
            <span className={styles.label}>Favourites</span>
            <span className={styles.count}>
              {favoritesCount + favoriteCharactersCount}
            </span>
          </Button>
        )}
        {!!user.raUsername && (
          <Button
            className={styles.btn}
            active={currentList === RETROACHIEVEMENTS_TAB}
            color={ButtonColor.TRANSPARENT}
            href={getProfileHref(user.userName, RETROACHIEVEMENTS_TAB)}
            prefetch={false}
            onClick={closeMenu}
          >
            <span className={styles.label}>RetroAchievements</span>
            <span className={styles.count}>{raGames.length}</span>
          </Button>
        )}
        {!!user.steam?.steamId && (
          <Button
            className={styles.btn}
            active={currentList === STEAM_TAB}
            color={ButtonColor.TRANSPARENT}
            href={getProfileHref(user.userName, STEAM_TAB)}
            prefetch={false}
            onClick={closeMenu}
          >
            <span className={styles.label}>Steam</span>
            <span className={styles.count}>
              {user.steam.libraryCount ??
                user.steam.achievements?.filter(({ gameId }) => !!gameId)
                  .length ??
                0}
            </span>
          </Button>
        )}
        {!!portGames.length && (
          <Button
            className={styles.btn}
            active={currentList === PORTS_TAB}
            color={ButtonColor.TRANSPARENT}
            href={getProfileHref(user.userName, PORTS_TAB)}
            prefetch={false}
            onClick={closeMenu}
          >
            <span className={styles.label}>MoonCellar</span>
            <span className={styles.count}>{portGames.length}</span>
          </Button>
        )}
        {(isAuthedUser || !!visibleLists.length) && (
          <Button
            className={styles.btn}
            active={isListsTab}
            color={ButtonColor.TRANSPARENT}
            href={getProfileHref(user.userName, "lists")}
            prefetch={false}
            onClick={closeMenu}
          >
            <span className={styles.label}>Lists</span>
            <span className={styles.count}>{visibleLists.length}</span>
          </Button>
        )}
        {!!likedLists.length && (
          <Button
            className={styles.btn}
            active={isLikedTab}
            color={ButtonColor.TRANSPARENT}
            href={getProfileHref(user.userName, "liked")}
            prefetch={false}
            onClick={closeMenu}
          >
            <span className={styles.label}>Liked lists</span>
            <span className={styles.count}>{likedLists.length}</span>
          </Button>
        )}
        <Button
          className={styles.btn}
          active={currentList === ACTIVITY_TAB}
          color={ButtonColor.TRANSPARENT}
          href={getProfileHref(user.userName, ACTIVITY_TAB)}
          prefetch={false}
          onClick={closeMenu}
        >
          <span className={styles.label}>Activity</span>
        </Button>
      </Box>
    </div>
  );
};
