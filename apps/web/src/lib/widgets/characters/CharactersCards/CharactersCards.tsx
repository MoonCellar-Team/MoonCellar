import { FC } from "react";
import { ICharacterResponse } from "@mooncellar/schemas";
import { CharacterCard } from "@/src/lib/entities/character/ui/CharacterCard";
import { CharacterCardSkeleton } from "@/src/lib/entities/character/ui/CharacterCardSkeleton";
import { getCharacterHref } from "@/src/lib/shared/utils/links.utils";
import styles from "./CharactersCards.module.scss";

const PRIORITY_COUNT = 6;
const SKELETON_COUNT = 18;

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
  if (!isLoading && !characters?.length) return null;

  return (
    <div
      className={styles.grid}
      role={isLoading ? "status" : undefined}
      aria-label={isLoading ? "Loading characters" : undefined}
    >
      {isLoading
        ? Array.from({ length: skeletonCount ?? SKELETON_COUNT }, (_, index) => (
            <CharacterCardSkeleton key={index} />
          ))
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
