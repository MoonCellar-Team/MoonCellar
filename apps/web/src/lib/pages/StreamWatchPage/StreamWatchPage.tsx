"use client";

import { Box } from "@/src/lib/shared/ui/Box";
import { Breadcrumbs } from "@/src/lib/shared/ui/Breadcrumbs";
import { STREAM_PATH, STREAM_WATCH_PATH } from "@/src/lib/shared/constants";
import { StreamViewer } from "@/src/lib/widgets/stream/StreamViewer";
import styles from "./StreamWatchPage.module.scss";

interface IStreamWatchPageProps {
  code?: string;
}

export const StreamWatchPage = ({ code }: IStreamWatchPageProps) => (
  <Box classNameContent={styles.page}>
    <Breadcrumbs
      items={[
        { name: "Home", href: "/" },
        { name: "MoonStream", href: STREAM_PATH },
        { name: "Watch", href: STREAM_WATCH_PATH },
      ]}
    />

    <StreamViewer code={code} />
  </Box>
);
