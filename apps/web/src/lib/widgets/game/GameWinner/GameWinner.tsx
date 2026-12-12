import { FC } from "react";
import Link from "next/link";
import { IGameResponse } from "@mooncellar/schemas";
import { GameCard } from "@/src/lib/widgets/game/GameCard";
import { GameMedia } from "@/src/lib/entities/game/ui/GameMedia";
import { GameStatsBoxes } from "@/src/lib/entities/game/ui/GameStatsBoxes";
import { GameFacts } from "@/src/lib/entities/game/ui/GameFacts";
import { useCommonStore } from "@/src/lib/shared/store/common.store";
import { ExpandableBlock } from "@/src/lib/shared/ui/ExpandableBlock";
import { SvgOpenWindow, SvgRandom } from "@/src/lib/shared/ui/svg";
import { SvgCrown } from "@/src/lib/shared/ui/svg/SvgCrown";
import { useHideAdult } from "@/src/lib/shared/hooks/useHideAdult";
import { isAdultGame } from "@/src/lib/shared/utils/adult.utils";
import { dateRegions } from "@/src/lib/shared/constants";
import styles from "./GameWinner.module.scss";

const CARD_STYLE = {
  width: "100%",
  minWidth: 0,
  maxWidth: "none",
  maxHeight: "none",
  padding: 0,
};

interface IGameWinnerProps {
  game: IGameResponse;
  isRoyal?: boolean;
  isCompact?: boolean;
  label?: string;
}

export const GameWinner: FC<IGameWinnerProps> = ({
  game,
  isRoyal = false,
  isCompact = false,
  label,
}) => {
  const systems = useCommonStore((state) => state.systems);
  const hideMedia = useHideAdult() && isAdultGame(game);

  const platformName = (id: string) =>
    systems?.find((system) => system._id === id)?.name;

  const facts = [
    { label: "Game modes", value: game.modes ?? [] },
    { label: "Themes", value: game.themes ?? [] },
    { label: "Languages", value: game.languages ?? [] },
  ].filter((fact) => fact.value.length);

  const releases = [...(game.release_dates ?? [])].sort(
    (a, b) => (a.date ?? 0) - (b.date ?? 0)
  );
  const hasMore = !!game.storyline || !!releases.length || !!facts.length;

  return (
    <article className={isCompact ? `${styles.winner} ${styles.winner_compact}` : styles.winner}>
      <header className={styles.winner__head}>
        <div className={styles.winner__cover}>
          <GameCard game={game} isInfoDisabled style={CARD_STYLE} />
        </div>
        <div className={styles.winner__title}>
          {!isCompact && (
            <p className={styles.winner__eyebrow} data-royal={isRoyal}>
              {isRoyal ? <SvgCrown /> : <SvgRandom />}
              {isRoyal ? "Last one standing" : "The wheel chose"}
            </p>
          )}
          {isCompact && !!label && (
            <p className={styles.winner__eyebrow}>{label}</p>
          )}
          <h2 className={styles.winner__name}>{game.name}</h2>
          <GameFacts game={game} className={styles.winner__info} />
          <Link href={`/games/${game.slug}`} className={styles.winner__open}>
            <SvgOpenWindow />
            Open game page
          </Link>
        </div>
      </header>

      {!isCompact && <GameStatsBoxes game={game} isBoxed={false} />}

      {!isCompact && !!game.summary && (
        <ExpandableBlock title="Summary" mode="scroll">
          <p className={styles.winner__summary}>{game.summary}</p>
        </ExpandableBlock>
      )}

      {!isCompact && !hideMedia && <GameMedia game={game} isBoxed={false} />}

      {!isCompact && hasMore && (
        <details className={styles.winner__more}>
          <summary>More about the game</summary>
          <div className={styles.winner__moreBody}>
            {!!facts.length && (
              <dl className={styles.winner__facts}>
                {facts.map((fact) => (
                  <div key={fact.label}>
                    <dt>{fact.label}</dt>
                    <dd>{fact.value.join(", ")}</dd>
                  </div>
                ))}
              </dl>
            )}
            {!!game.storyline && (
              <ExpandableBlock title="Storyline" mode="scroll">
                <p className={styles.winner__summary}>{game.storyline}</p>
              </ExpandableBlock>
            )}
            {!!releases.length && (
              <ul className={styles.winner__releases}>
                {releases.map((release, index) => (
                  <li key={`${release.date ?? "tbd"}-${index}`}>
                    {release.human ?? "TBD"} ·{" "}
                    {platformName(release.platformId) ?? "Unknown platform"}
                    {!!release.region && !!dateRegions[+release.region - 1] && (
                      <span> ({dateRegions[+release.region - 1]})</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </details>
      )}
    </article>
  );
};
