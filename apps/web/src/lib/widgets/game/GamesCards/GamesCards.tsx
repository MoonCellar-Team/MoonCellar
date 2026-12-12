import { CSSProperties, FC, ReactNode } from "react";
import classNames from "classnames";
import styles from "./GamesCards.module.scss";
import { IGameResponse } from "@mooncellar/schemas";
import { GameCard, GameCardSkeleton } from "@/src/lib/widgets/game/GameCard";
import { Scrollbar } from "@/src/lib/shared/ui/Scrollbar";

const PRIORITY_COUNT = 6;
const COLUMN_TIERS = [2, 3, 4, 5, 6];
const MIN_COLUMNS = 2;
const SKELETON_COUNT = 12;

export const getSnappedColumns = (limit: number, columns?: number) =>
  COLUMN_TIERS.reduce<Record<string, number>>((vars, tier) => {
    let count = columns ? Math.min(tier, columns) : tier;

    while (count > MIN_COLUMNS && limit % count !== 0) {
      count -= 1;
    }

    return { ...vars, [`--games-columns-${tier}`]: count };
  }, {});

interface IGamesCardsProps {
  children?: ReactNode;
  games?: IGameResponse[];
  gameClassName?: string;
  isWithoutScroll?: boolean;
  columns?: number;
  limit?: number;
  additionalGameNode?: (game: IGameResponse) => ReactNode;
  getRank?: (game: IGameResponse) => number | undefined;
  isSelectable?: boolean;
  selectedIds?: string[];
  onSelectGame?: (gameId: string) => void;
  isLoading?: boolean;
  skeletonCount?: number;
}

export const GamesCards: FC<IGamesCardsProps> = ({
  children,
  games,
  gameClassName,
  isWithoutScroll,
  columns,
  limit,
  additionalGameNode,
  getRank,
  isSelectable,
  selectedIds,
  onSelectGame,
  isLoading,
  skeletonCount,
}) => {
  if (!isLoading && !games?.length) return null;

  const grid = (
    <div
      className={classNames(styles.block__grid, {
        [styles.block__grid_limited]: !!columns && !limit,
        [styles.block__grid_snapped]: !!limit,
      })}
      style={
        limit
          ? (getSnappedColumns(limit, columns) as CSSProperties)
          : columns
            ? ({ "--games-columns": columns } as CSSProperties)
            : undefined
      }
      role={isLoading ? "status" : undefined}
      aria-label={isLoading ? "Loading" : undefined}
    >
      {isLoading &&
        Array.from(
          { length: skeletonCount ?? limit ?? SKELETON_COUNT },
          (_, index) => (
            <div key={index} className={gameClassName}>
              <GameCardSkeleton />
            </div>
          )
        )}
      {!isLoading &&
        games?.map((game, index) => (
          <div key={game._id} className={gameClassName}>
            <GameCard
              game={game}
              rank={getRank?.(game)}
              priority={index < PRIORITY_COUNT}
              isSelectable={isSelectable}
              isSelected={selectedIds?.includes(game._id)}
              onSelect={onSelectGame}
            />
            {additionalGameNode?.(game)}
          </div>
        ))}
    </div>
  );

  if (isWithoutScroll) {
    return (
      <div
        className={classNames(styles.block, {
          [styles.block_snapped]: !!limit,
        })}
      >
        {grid}
        {children}
      </div>
    );
  }

  return (
    <div
      className={classNames(styles.block, {
        [styles.block_snapped]: !!limit,
      })}
    >
      <Scrollbar
        type="absolute"
        classNameContainer={styles.block__container}
        classNameContent={styles.block__content}
        classNameScrollbar={styles.block__scrollbar}
        classNameLine={styles.block__line}
        contentStyle={{ maxHeight: "100%" }}
        fadeType="both"
        fadeColor="var(--color-bg-primary)"
      >
        {grid}
      </Scrollbar>
      {children}
    </div>
  );
};
