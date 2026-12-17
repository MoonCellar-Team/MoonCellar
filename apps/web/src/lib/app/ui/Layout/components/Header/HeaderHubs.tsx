import Link from "next/link";
import cl from "classnames";
import { FC, useId, useMemo } from "react";
import { ADULT_THEME_NAME } from "@mooncellar/schemas";
import { useHubCountsQuery } from "@/src/lib/entities/game/api/game.queries";
import { usePlatformOptionsQuery } from "@/src/lib/entities/platform/api/platform.queries";
import { useHideAdult } from "@/src/lib/shared/hooks/useHideAdult";
import { Scrollbar } from "@/src/lib/shared/ui/Scrollbar";
import { toSlug } from "@/src/lib/shared/utils/slug.utils";
import styles from "./HeaderHubs.module.scss";

interface IHubMenuItem {
  name: string;
  count: number;
  href: string;
}

interface IHubMenuGroup {
  key: string;
  title: string;
  items: IHubMenuItem[];
}

interface IHeaderHubsProps {
  onNavigate: () => void;
  isStacked?: boolean;
}

const HUB_SKELETON_ROWS = 6;

const HubList: FC<{ isStacked?: boolean; children: React.ReactNode }> = ({
  isStacked,
  children,
}) => {
  const list = <ul className={styles.items}>{children}</ul>;

  if (isStacked) return list;

  return (
    <Scrollbar
      type="absolute"
      fadeType="both"
      fadeColor="var(--color-bg-secondary)"
      classNameContainer={styles.list}
      contentStyle={{
        maxHeight: "var(--popover-max-height)",
        padding: "0 var(--padding-x2) 0 0",
      }}
    >
      {list}
    </Scrollbar>
  );
};

const byCountDesc = <T,>(
  rows: T[],
  getCount: (row: T) => number
): T[] => [...rows].sort((a, b) => getCount(b) - getCount(a));

const useHubMenuGroups = (): {
  groups: IHubMenuGroup[];
  isPending: boolean;
} => {
  const { data, isPending } = useHubCountsQuery();
  const {
    data: platformOptions,
    isPending: isPlatformsPending,
  } = usePlatformOptionsQuery();
  const isAdultHidden = useHideAdult();

  return useMemo(() => {
    const platformNames = new Map(
      (platformOptions ?? []).map((platform) => [platform.slug, platform.name])
    );

    const groups: IHubMenuGroup[] = [
      {
        key: "genres",
        title: "Genres",
        items: byCountDesc(
          data?.genres ?? [],
          (item) => item.count
        ).map(({ genre, count }) => ({
          name: genre,
          count,
          href: `/games/genre/${toSlug(genre)}`,
        })),
      },
      {
        key: "platforms",
        title: "Platforms",
        items: byCountDesc(
          (data?.platforms ?? []).filter(({ platform }) =>
            platformNames.has(platform)
          ),
          (item) => item.count
        ).map(({ platform, count }) => ({
          name: platformNames.get(platform) ?? platform,
          count,
          href: `/games/platform/${platform}`,
        })),
      },
      {
        key: "themes",
        title: "Themes",
        items: byCountDesc(data?.themes ?? [], (item) => item.count)
          .filter(
            ({ theme }) => !(isAdultHidden && theme === ADULT_THEME_NAME)
          )
          .map(({ theme, count }) => ({
            name: theme,
            count,
            href: `/games/theme/${toSlug(theme)}`,
          })),
      },
    ];

    return { groups, isPending: isPending || isPlatformsPending };
  }, [data, platformOptions, isPlatformsPending, isAdultHidden, isPending]);
};

export const HeaderHubs: FC<IHeaderHubsProps> = ({
  onNavigate,
  isStacked,
}) => {
  const { groups, isPending } = useHubMenuGroups();
  const titleIdPrefix = useId();

  return (
    <nav
      aria-label="Genres, platforms and themes"
      className={cl(styles.root, { [styles.root_stacked]: isStacked })}
    >
      {groups.map((group) => (
        <section
          key={group.key}
          className={styles.column}
          aria-labelledby={`${titleIdPrefix}-${group.key}`}
        >
          <div className={styles.head}>
            <h3 id={`${titleIdPrefix}-${group.key}`} className={styles.title}>
              {group.title}
            </h3>
            {!isPending && (
              <span className={styles.total}>{group.items.length}</span>
            )}
          </div>
          <HubList isStacked={isStacked}>
            {isPending
              ? Array.from({ length: HUB_SKELETON_ROWS }, (_, index) => (
                  <li key={index} className={styles.skeleton} aria-hidden />
                ))
              : group.items.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      prefetch={false}
                      className={styles.item}
                      onClick={onNavigate}
                    >
                      <span className={styles.name}>{item.name}</span>
                      <span className={styles.count}>
                        {item.count.toLocaleString("en-US")}
                      </span>
                    </Link>
                  </li>
                ))}
          </HubList>
        </section>
      ))}
    </nav>
  );
};
