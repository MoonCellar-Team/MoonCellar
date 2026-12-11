import { FC } from "react";
import { ICharacterResponse } from "@mooncellar/schemas";
import { CharacterProfile } from "@/src/lib/entities/character/ui/CharacterProfile";
import { FavoriteCharacterButton } from "@/src/lib/features/favorites/ui/FavoriteCharacterButton";
import { CharacterGames } from "@/src/lib/widgets/characters/CharacterGames";
import { Button, ButtonColor } from "@/src/lib/shared/ui/Button";
import { SvgLink } from "@/src/lib/shared/ui/svg";
import { getCharacterHref } from "@/src/lib/shared/utils/links.utils";

const ICON_STYLE = {
  color: "inherit",
  width: "var(--padding-x4)",
  height: "var(--padding-x4)",
  minWidth: "var(--padding-x4)",
  minHeight: "var(--padding-x4)",
};

export const CharacterDetails: FC<{ character: ICharacterResponse }> = ({
  character,
}) => (
  <CharacterProfile
    character={character}
    action={
      <>
        <FavoriteCharacterButton character={character} />
        {!!character.slug && (
          <Button
            href={getCharacterHref(character.slug)}
            color={ButtonColor.TRANSPARENT}
          >
            <SvgLink style={ICON_STYLE} />
            Open page
          </Button>
        )}
      </>
    }
    games={<CharacterGames games={character?.gameIds} />}
  />
);
