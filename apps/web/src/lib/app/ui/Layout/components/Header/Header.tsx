import { useIsAuthHydrated } from "@/src/lib/shared/hooks/useIsAuthHydrated";
import { UserMenu } from "@/src/lib/features/user/ui/UserMenu";
import { NotificationsBell } from "@/src/lib/widgets/notifications/NotificationsBell";
import { useAuthStore } from "@/src/lib/shared/store/auth.store";
import { Box } from "@/src/lib/shared/ui/Box";
import { modal } from "@/src/lib/shared/ui/Modal";
import { Popover } from "@/src/lib/shared/ui/Popover";
import { PopoverSheet } from "@/src/lib/shared/ui/Popover/PopoverSheet";
import { SearchModal } from "@/src/lib/widgets/search/SearchModal";
import { Separator } from "@/src/lib/shared/ui/Separator";
import {
  SvgSearch,
  SvgGames,
  SvgGauntlet,
  SvgRandom,
  SvgBurger,
  SvgListBullet,
  SvgCharacters,
  SvgNews,
  SvgCalendar,
  SvgVideoPlay,
  SvgChevron,
} from "@/src/lib/shared/ui/svg";
import { CALENDAR_PATH, STREAM_PATH } from "@/src/lib/shared/constants";
import Link from "next/link";
import Image from "next/image";
import {
  CSSProperties,
  FC,
  FocusEvent,
  KeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import cl from "classnames";
import { usePathname } from "next/navigation";
import styles from "./Header.module.scss";
import { ButtonGroup } from "@/src/lib/shared/ui/Button/ButtonGroup";
import { IButtonGroupItem } from "@/src/lib/shared/types/buttons.type";
import { Button, ButtonColor } from "@/src/lib/shared/ui/Button";
import { gamesApi } from "@/src/lib/shared/api";
import { useRouter } from "next/navigation";
import { useCloseEvents } from "@/src/lib/shared/hooks/useCloseEvents";
import { HeaderHubs } from "./HeaderHubs";
import { HeaderPrefetch } from "./HeaderPrefetch";
import { Scrollbar } from "@/src/lib/shared/ui/Scrollbar";

const HUBS_PANEL_ID = "header-hubs-panel";
const HUB_MENU_HOVER_CLOSE_MS = 180;
const HUB_PANEL_RESERVED_HEIGHT = 420;

const SHEET_CONTENT_STYLE: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  flex: "1 1 auto",
  minHeight: 0,
  padding: 0,
  overflow: "hidden",
};

const isHoverable = (): boolean => window.matchMedia("(hover: hover)").matches;

export const Header: FC = () => {
  const isAuthHydrated = useIsAuthHydrated();
  const isAuth = useAuthStore((state) => state.isAuth);
  const isAdmin = useAuthStore((state) => state.isAdmin);

  const router = useRouter();
  const pathname = usePathname();

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isHubsOpen, setIsHubsOpen] = useState(false);
  const [isBurgerHubsOpen, setIsBurgerHubsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const burgerAnchorRef = useRef<HTMLDivElement>(null);
  const hubsTriggerRef = useRef<HTMLDivElement>(null);
  const hubsPanelRef = useRef<HTMLDivElement>(null);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const closeMenu = useCallback(() => setIsMenuOpen(false), []);
  const closeHubs = useCallback(() => setIsHubsOpen(false), []);
  const closeBurgerHubs = useCallback(() => setIsBurgerHubsOpen(false), []);

  const closeAll = useCallback(() => {
    setIsMenuOpen(false);
    setIsHubsOpen(false);
    setIsBurgerHubsOpen(false);
  }, []);

  useCloseEvents([menuRef], closeMenu);

  useEffect(() => {
    closeAll();
  }, [pathname, closeAll]);

  const clearHoverTimer = useCallback(() => {
    if (!hoverTimerRef.current) return;

    clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = null;
  }, []);

  useEffect(() => clearHoverTimer, [clearHoverTimer]);

  const hubsEnterHandler = useCallback(() => {
    if (!isHoverable()) return;

    clearHoverTimer();
    setIsHubsOpen(true);
  }, [clearHoverTimer]);

  const hubsLeaveHandler = useCallback(() => {
    if (!isHoverable()) return;

    clearHoverTimer();
    hoverTimerRef.current = setTimeout(() => {
      if (
        hubsTriggerRef.current?.matches(":hover") ||
        hubsPanelRef.current?.matches(":hover")
      ) {
        return;
      }

      closeHubs();
    }, HUB_MENU_HOVER_CLOSE_MS);
  }, [clearHoverTimer, closeHubs]);

  const hubsBlurHandler = useCallback((event: FocusEvent<HTMLElement>) => {
    const nextFocus = event.relatedTarget as Node | null;

    if (
      nextFocus &&
      (hubsTriggerRef.current?.contains(nextFocus) ||
        hubsPanelRef.current?.contains(nextFocus))
    ) {
      return;
    }

    setIsHubsOpen(false);
  }, []);

  const hubsKeyDownHandler = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      if (event.key === "Escape" && isHubsOpen) {
        setIsHubsOpen(false);
        hubsTriggerRef.current
          ?.querySelector<HTMLElement>("a, button")
          ?.focus();

        return;
      }

      if (event.key !== "ArrowDown" || isHubsOpen) return;

      event.preventDefault();
      setIsHubsOpen(true);
      requestAnimationFrame(() =>
        hubsPanelRef.current?.querySelector<HTMLElement>("a")?.focus()
      );
    },
    [isHubsOpen]
  );

  const searchClickHandler = useCallback(() => {
    closeMenu();
    modal.open(<SearchModal />, { id: "search-games" });
  }, [closeMenu]);

  const randomClickHandler = useCallback(async () => {
    closeMenu();
    const res = await gamesApi.getRandomSlug();

    router.push(`/games/${res.data.slug}`);
  }, [router, closeMenu]);

  const menuButtons = useMemo(
    () =>
      [
        {
          title: [
            <SvgGauntlet key="icon" className={styles.svg} />,
            <span key="label">Gauntlet</span>,
          ],
          link: "/gauntlet",
          prefetch: false,
          color: ButtonColor.TRANSPARENT,
          onClick: closeMenu,
        },
        {
          title: [
            <SvgCalendar key="icon" className={styles.svg} />,
            <span key="label">Calendar</span>,
          ],
          link: CALENDAR_PATH,
          prefetch: false,
          color: ButtonColor.TRANSPARENT,
          onClick: closeMenu,
        },
        {
          title: [
            <SvgRandom key="icon" className={styles.svg} />,
            <span key="label">Random</span>,
          ],
          onClick: randomClickHandler,
          color: ButtonColor.TRANSPARENT,
        },
        {
          title: [
            <SvgListBullet key="icon" className={styles.svg} />,
            <span key="label">Lists</span>,
          ],
          link: "/lists",
          prefetch: false,
          color: ButtonColor.TRANSPARENT,
          onClick: closeMenu,
        },
        {
          title: [
            <SvgCharacters key="icon" className={styles.svg} />,
            <span key="label">Characters</span>,
          ],
          link: "/characters",
          prefetch: false,
          color: ButtonColor.TRANSPARENT,
          onClick: closeMenu,
        },
        {
          title: [
            <SvgNews key="icon" className={styles.svg} />,
            <span key="label">News</span>,
          ],
          link: "/news",
          prefetch: false,
          color: ButtonColor.TRANSPARENT,
          onClick: closeMenu,
        },
        ...(isAuthHydrated && isAdmin
          ? [
              {
                title: [
                  <SvgVideoPlay key="icon" className={styles.svg} />,
                  <span key="label">MoonStream</span>,
                ],
                link: STREAM_PATH,
                prefetch: false,
                color: ButtonColor.TRANSPARENT,
                onClick: closeMenu,
              },
            ]
          : []),
      ] as IButtonGroupItem[],
    [randomClickHandler, closeMenu, isAuthHydrated, isAdmin]
  );

  const buttons = useMemo(
    () =>
      menuButtons.map((button) => ({
        ...button,
        compact: true,
      })) as IButtonGroupItem[],
    [menuButtons]
  );

  const chevron = (
    <SvgChevron
      size="12"
      className={cl(styles.svg, styles.hubs__chevron, {
        [styles.hubs__chevron_open]: isHubsOpen || isBurgerHubsOpen,
      })}
    />
  );

  return (
    <div className={styles.container}>
      <HeaderPrefetch />
      <div className={styles.container__left}>
        <Link
          href="/"
          prefetch={false}
          className={styles.title}
          aria-label="MoonCellar"
        >
          <Image
            src="/images/logo-text.png"
            alt="MoonCellar"
            width={747}
            height={165}
            priority
          />
        </Link>
        <Separator />
        <div className={styles.nav_mobile}>
          <div className={styles.burger} ref={burgerAnchorRef}>
            <div ref={menuRef}>
              <Button
                compact
                color={ButtonColor.TRANSPARENT}
                tooltip="Menu"
                aria-expanded={isMenuOpen}
                onClick={() => setIsMenuOpen((prev) => !prev)}
              >
                <SvgBurger size="24" className={styles.svg} isOpen={isMenuOpen} />
              </Button>
              {isMenuOpen && (
                <div className={styles.burger__dropdown}>
                  <Box
                    isWithBlur
                    classNameContent={styles.burger__content}
                    templateStyle={{ backgroundColor: "var(--color-bg-primary)" }}
                  >
                    <div className={styles.burger__buttons}>
                      <Button
                        compact
                        color={ButtonColor.TRANSPARENT}
                        aria-haspopup="true"
                        aria-expanded={isBurgerHubsOpen}
                        onClick={() => {
                          setIsMenuOpen(false);
                          setIsBurgerHubsOpen(true);
                        }}
                      >
                        <SvgGames className={styles.svg} />
                        <span>Games</span>
                      </Button>
                      <ButtonGroup buttons={buttons} />
                    </div>
                  </Box>
                </div>
              )}
            </div>
            <PopoverSheet
              isOpen={isBurgerHubsOpen}
              anchorRef={burgerAnchorRef}
              onClose={closeBurgerHubs}
              title="Browse"
              contentStyle={SHEET_CONTENT_STYLE}
            >
              <div className={styles.sheet}>
                <Scrollbar
                  type="absolute"
                  fadeType="both"
                  fadeColor="var(--color-bg-primary)"
                  classNameContainer={styles.sheet__scroll}
                  contentStyle={{
                    maxHeight: "100%",
                    padding: "0 var(--padding-x2) 0 0",
                  }}
                >
                  <HeaderHubs isStacked onNavigate={closeAll} />
                </Scrollbar>
                <div className={styles.sheet__cta}>
                  <Button
                    color={ButtonColor.ACCENT}
                    href="/games"
                    prefetch={false}
                    onClick={closeAll}
                  >
                    Browse games
                  </Button>
                </div>
              </div>
            </PopoverSheet>
          </div>
        </div>
        <div className={styles.nav_desktop}>
          <div
            className={styles.hubs}
            ref={hubsTriggerRef}
            onMouseEnter={hubsEnterHandler}
            onMouseLeave={hubsLeaveHandler}
            onBlur={hubsBlurHandler}
            onKeyDown={hubsKeyDownHandler}
          >
            <Button
              compact
              color={ButtonColor.TRANSPARENT}
              href="/games"
              prefetch={false}
              aria-haspopup="true"
              aria-expanded={isHubsOpen}
              aria-controls={HUBS_PANEL_ID}
              onClick={closeHubs}
            >
              <SvgGames className={styles.svg} />
              <span>Games</span>
              {chevron}
            </Button>
          </div>
          <Popover
            anchorRef={hubsTriggerRef}
            isOpen={isHubsOpen}
            onClose={closeHubs}
            width="720px"
            contentStyle={{ padding: 0 }}
            templateStyle={{
              backgroundColor: "var(--color-bg-secondary)",
              backdropFilter: "none",
            }}
            reservedHeight={HUB_PANEL_RESERVED_HEIGHT}
          >
            <div
              id={HUBS_PANEL_ID}
              ref={hubsPanelRef}
              className={styles.hubs__content}
              onPointerEnter={clearHoverTimer}
              onPointerLeave={hubsLeaveHandler}
              onBlur={hubsBlurHandler}
              onKeyDown={hubsKeyDownHandler}
            >
              <HeaderHubs onNavigate={closeAll} />
            </div>
          </Popover>
          <ButtonGroup buttons={buttons} />
        </div>
      </div>
      <div className={styles.container__right}>
        <Button
          compact
          isOnlyIcon
          color={ButtonColor.TRANSPARENT}
          tooltip="Search"
          onClick={searchClickHandler}
        >
          <SvgSearch size="20" className={styles.svg} />
        </Button>
        {isAuthHydrated && isAuth && <NotificationsBell />}
        {isAuthHydrated && <UserMenu />}
      </div>
    </div>
  );
};
