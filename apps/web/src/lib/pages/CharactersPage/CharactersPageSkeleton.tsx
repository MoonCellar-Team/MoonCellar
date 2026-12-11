"use client";

import { FC } from "react";
import { CHARACTERS_PAGE_SIZE } from "@mooncellar/schemas";
import { CharactersCards } from "@/src/lib/widgets/characters/CharactersCards";
import { BGImage } from "@/src/lib/shared/ui/BGImage";
import { Box } from "@/src/lib/shared/ui/Box";
import { PageCrumbsSkeleton } from "@/src/lib/shared/ui/PageSkeleton";
import { SectionTitle } from "@/src/lib/shared/ui/SectionTitle";
import { Skeleton } from "@/src/lib/shared/ui/Skeleton";
import styles from "./CharactersPage.module.scss";

const APPLIED_FILTER_WIDTHS = [
  "calc(var(--padding-x25) + var(--padding-x3))",
  "calc(var(--padding-x25) + var(--padding-x8))",
];

interface ICharactersPageSkeletonProps {
  isFiltered?: boolean;
}

export const CharactersPageSkeleton: FC<ICharactersPageSkeletonProps> = ({
  isFiltered,
}) => (
  <>
    <BGImage />
    <Box
      contentStyle={{
        minHeight: "var(--page-height-available)",
        position: "relative",
      }}
    >
      <div className={styles.page}>
        <PageCrumbsSkeleton />
        <SectionTitle as="h1">
          <Skeleton shape="text" width="var(--page-skeleton-title-width)" />
        </SectionTitle>
        {isFiltered && (
          <div className={styles.page__chips}>
            {APPLIED_FILTER_WIDTHS.map((width) => (
              <Skeleton
                key={width}
                width={width}
                height="var(--padding-x5)"
                radius="var(--radius-x4)"
              />
            ))}
          </div>
        )}
        <CharactersCards isLoading skeletonCount={CHARACTERS_PAGE_SIZE} />
      </div>
    </Box>
  </>
);
