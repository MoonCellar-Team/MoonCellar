"use client";

import { CSSProperties, FC, useLayoutEffect, useRef, useState } from "react";
import { ICharacterResponse } from "@mooncellar/schemas";
import classNames from "classnames";
import { CharacterCard } from "@/src/lib/entities/character/ui/CharacterCard";
import { CharacterCardSkeleton } from "@/src/lib/entities/character/ui/CharacterCardSkeleton";
import { getCharacterHref } from "@/src/lib/shared/utils/links.utils";
import styles from "./CharactersCards.module.scss";

const PRIORITY_COUNT = 6;
const SKELETON_COUNT = 18;
const MAX_CARD_WIDTH = 300;

interface ICharactersCardsProps {
  characters?: ICharacterResponse[];
  isLoading?: boolean;
  skeletonCount?: number;
}

export const CharactersCards: FC<ICharactersCardsProps> = ({
  characters,
  isLoading,
  skeletonCount,
}) => {
  const gridRef = useRef<HTMLDivElement>(null);
  const [columns, setColumns] = useState<number>();

  const count = isLoading
    ? (skeletonCount ?? SKELETON_COUNT)
    : (characters?.length ?? 0);

  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid || !count) return;

    const update = () => {
      const computed = getComputedStyle(grid);
      const gap = parseFloat(computed.columnGap) || 8;
      const minWidth =
        parseFloat(computed.getPropertyValue("--character-card-min-width")) ||
        138;
      const width = grid.clientWidth;
      if (!width) return;

      const maxColumns = Math.max(
        1,
        Math.floor((width + gap) / (minWidth + gap))
      );

      let next = maxColumns;
      for (let candidate = maxColumns; candidate >= 2; candidate -= 1) {
        if (count % candidate === 0) {
          next = candidate;
          break;
        }
      }

      if (count % next !== 0) {
        next = Math.ceil(count / Math.ceil(count / maxColumns));
      }

      const cardWidth = (width - (next - 1) * gap) / next;
      if (cardWidth > MAX_CARD_WIDTH) next = maxColumns;

      const value = next === maxColumns ? undefined : next;
      setColumns((previous) => (previous === value ? previous : value));
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(grid);
    return () => observer.disconnect();
  }, [count]);

  if (!isLoading && !characters?.length) return null;

  return (
    <div
      ref={gridRef}
      className={classNames(styles.grid, {
        [styles.grid_balanced]: !!columns,
      })}
      style={
        columns
          ? ({ "--character-columns": columns } as CSSProperties)
          : undefined
      }
      role={isLoading ? "status" : undefined}
      aria-label={isLoading ? "Loading characters" : undefined}
    >
      {isLoading
        ? Array.from(
            { length: skeletonCount ?? SKELETON_COUNT },
            (_, index) => <CharacterCardSkeleton key={index} />
          )
        : characters?.map((character, index) => (
            <CharacterCard
              key={character._id}
              character={character}
              href={getCharacterHref(character.slug)}
              priority={index < PRIORITY_COUNT}
            />
          ))}
    </div>
  );
};
