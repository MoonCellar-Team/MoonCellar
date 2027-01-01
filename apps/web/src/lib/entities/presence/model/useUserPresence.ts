"use client";

import { useEffect, useState } from "react";
import type { IPresenceNowPlaying } from "@mooncellar/schemas";
import { followPresence } from "@/src/lib/shared/socket/presence.socket";

export const useUserPresence = (
  userId: string,
  initialPresence?: IPresenceNowPlaying | null
) => {
  const [presence, setPresence] = useState<IPresenceNowPlaying | null>(
    initialPresence ?? null
  );

  useEffect(() => {
    setPresence(initialPresence ?? null);
  }, [userId, initialPresence]);

  useEffect(() => {
    if (!userId) return;
    return followPresence(userId, (next) => {
      setPresence(next);
    });
  }, [userId]);

  return presence;
};
