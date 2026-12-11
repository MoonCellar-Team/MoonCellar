import { FC } from "react";
import { Skeleton } from "@/src/lib/shared/ui/Skeleton";
import styles from "./CharacterCardSkeleton.module.scss";

export const CharacterCardSkeleton: FC = () => (
  <span className={styles.skeleton} aria-hidden="true">
    <Skeleton aspectRatio="3 / 4" radius="var(--radius-x3)" />
    <Skeleton shape="text" count={2} gap="var(--gap-x1)" />
  </span>
);
