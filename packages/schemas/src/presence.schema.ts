import { z } from "zod";
import { ObjectIdSchema } from "./utils";

export const PresenceNowPlayingSchema = z.object({
  gameId: z.string(),
  gameSlug: z.string(),
  gameName: z.string(),
  gameCover: z.string().nullable().optional(),
  startedAt: z.string(),
  updatedAt: z.string(),
  client: z.string().optional(),
});

export const PresenceHeartbeatRequestSchema = z
  .object({
    gameId: ObjectIdSchema.optional(),
    slug: z.string().trim().min(1).max(256).optional(),
    client: z.string().trim().min(1).max(64).optional(),
  })
  .refine((value) => Boolean(value.gameId || value.slug), {
    message: "Either gameId or slug is required",
  });

export const PresenceResponseSchema = z.object({
  nowPlaying: PresenceNowPlayingSchema.nullable(),
});

export type IPresenceNowPlaying = z.infer<typeof PresenceNowPlayingSchema>;
export type IPresenceHeartbeatRequest = z.infer<
  typeof PresenceHeartbeatRequestSchema
>;
export type IPresenceResponse = z.infer<typeof PresenceResponseSchema>;
