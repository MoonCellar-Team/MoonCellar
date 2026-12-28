"use client";

import NextImage from "next/image";
import NextLink from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ComponentType, ReactNode } from "react";
import {
  WebUIImageProps,
  WebUILinkProps,
  WebUIProvider,
} from "@mooncellar/web-ui";
import { useCommonStore } from "@/src/lib/shared/store/common.store";
import { useExpandStore } from "@/src/lib/shared/store/expand.store";
import { useSettingsStore } from "@/src/lib/shared/store/settings.store";
import { useStatesStore } from "@/src/lib/shared/store/states.store";

const AdaptedNextLink: ComponentType<WebUILinkProps> = (props) => (
  <NextLink {...props} />
);

const AdaptedNextImage: ComponentType<WebUIImageProps> = (props) => (
  <NextImage {...props} />
);

const useAppViewport = () => {
  const isMobile = useStatesStore((state) => state.isMobile);
  const isSmall = useStatesStore((state) => state.isSmall);
  return { isMobile, isSmall };
};

const useAppExpand = () => {
  const expanded = useExpandStore((state) => state.expanded);
  const setExpanded = useExpandStore((state) => state.setExpanded);
  return { expanded, setExpanded };
};

const useAppRecentEmojis = () => {
  const recentEmojis = useSettingsStore((state) => state.recentEmojis);
  const addRecentEmoji = useSettingsStore((state) => state.addRecentEmoji);
  return { recentEmojis, addRecentEmoji };
};

const useAppScrollPosition = () => {
  const scrollPosition = useCommonStore((state) => state.scrollPosition);
  const setScrollPosition = useCommonStore((state) => state.setScrollPosition);
  return { scrollPosition, setScrollPosition };
};

export const MoonCellarWebUIProvider = ({
  children,
}: {
  children: ReactNode;
}) => (
  <WebUIProvider
    Link={AdaptedNextLink}
    Image={AdaptedNextImage}
    usePathname={usePathname}
    useSearchParams={useSearchParams}
    useViewport={useAppViewport}
    useExpand={useAppExpand}
    useRecentEmojis={useAppRecentEmojis}
    useScrollPosition={useAppScrollPosition}
  >
    {children}
  </WebUIProvider>
);
