"use client";

import { Box } from "@/src/lib/shared/ui/Box";
import { Button, ButtonColor } from "@/src/lib/shared/ui/Button";
import { EmptyState } from "@/src/lib/shared/ui/EmptyState";
import { SvgLock } from "@/src/lib/shared/ui/svg";
import styles from "./ContentUnavailable.module.scss";

export const ContentUnavailable = () => (
  <Box contentStyle={{ minHeight: "var(--page-height-available)" }}>
    <EmptyState
      variant="page"
      as="h1"
      eyebrow="Restricted"
      title="This content is unavailable."
      description="It is adult content, and your account settings or your region do not allow it."
      icon={
        <div className={styles.figure}>
          <SvgLock color="secondary" />
        </div>
      }
      action={
        <Button href="/games" color={ButtonColor.ACCENT}>
          Browse the catalogue
        </Button>
      }
    />
  </Box>
);
