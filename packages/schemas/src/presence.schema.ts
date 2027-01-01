import { z } from "zod";
import { categoriesZod } from "./playthroughs.schema";
import { ObjectIdSchema } from "./utils";

export const PresenceSourceSchema = z.enum(["mooncellar_hub", "steam"]);

export const PresenceUserStatsSchema = z.object({
  status: categoriesZod.optional(),
  isMastered: z.boolean().optional(),
  playtimeHours: z.number().optional(),
  achievementsUnlocked: z.number().optional(),
  achievementsTotal: z.number().optional(),
});

export const PresenceNowPlayingSchema = z.object({
  source: PresenceSourceSchema.default("mooncellar_hub"),
  gameId: z.string().nullable().optional(),
  gameSlug: z.string().nullable().optional(),
  gameName: z.string(),
  gameCover: z.string().nullable().optional(),
  gameBanner: z.string().nullable().optional(),
  gameReleaseYear: z.number().nullable().optional(),
  gameGenre: z.string().nullable().optional(),
  externalId: z.string().optional(),
  externalUrl: z.string().optional(),
  details: z.string().optional(),
  userStats: PresenceUserStatsSchema.optional(),
  startedAt: z.string(),
  updatedAt: z.string(),
  client: z.string().optional(),
});

export const PresenceHeartbeatRequestSchema = z
  .object({
    gameId: ObjectIdSchema.optional(),
    slug: z.string().trim().min(1).max(256).optional(),
    client: z.string().trim().min(1).max(64).optional(),
    details: z.string().trim().min(1).max(160).optional(),
  })
  .refine((value) => Boolean(value.gameId || value.slug), {
    message: "Either gameId or slug is required",
  });

export const PresenceResponseSchema = z.object({
  nowPlaying: PresenceNowPlayingSchema.nullable(),
});

export type IPresenceSource = z.infer<typeof PresenceSourceSchema>;
export type IPresenceUserStats = z.infer<typeof PresenceUserStatsSchema>;
export type IPresenceNowPlaying = z.infer<typeof PresenceNowPlayingSchema>;
export type IPresenceHeartbeatRequest = z.infer<
  typeof PresenceHeartbeatRequestSchema
>;
export type IPresenceResponse = z.infer<typeof PresenceResponseSchema>;
