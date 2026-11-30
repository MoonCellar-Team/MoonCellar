import { FC } from "react";
import Image from "next/image";
import Link from "next/link";
import { IUndatedRelease } from "@/src/lib/entities/game/model";
import styles from "./CalendarUndated.module.scss";

interface ICalendarUndatedProps {
  releases: IUndatedRelease[];
}

export const CalendarUndated: FC<ICalendarUndatedProps> = ({ releases }) => (
  <ul className={styles.list}>
    {releases.map(({ game, release }) => (
      <li key={game._id}>
        <Link href={`/games/${game.slug}`} className={styles.item}>
          {game.cover && (
            <Image
              src={game.cover}
              alt=""
              width={28}
              height={38}
              className={styles.cover}
            />
          )}
          <span className={styles.text}>
            <span className={styles.name}>{game.name}</span>
            <span className={styles.release}>{release ?? "No date yet"}</span>
          </span>
        </Link>
      </li>
    ))}
  </ul>
);
