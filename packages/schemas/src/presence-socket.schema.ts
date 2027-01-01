import { z } from "zod";
import { PresenceNowPlayingSchema } from "./presence.schema";
import { ObjectIdSchema } from "./utils";

export const PRESENCE_SOCKET_NAMESPACE = "/presence";
export const PRESENCE_ROOMS_LIMIT = 20;

export enum PresenceSocketEvent {
  FOLLOW = "presence:follow",
  UNFOLLOW = "presence:unfollow",
  UPDATED = "presence:updated",
}

export const PresenceRoomRequestSchema = z.object({
  userId: ObjectIdSchema.describe("User whose live presence the socket follows"),
});

export const PresenceRoomResponseSchema = z.object({
  ok: z.boolean().describe("Whether the socket joined or left the room"),
  nowPlaying: PresenceNowPlayingSchema.nullable().optional(),
  error: z.string().optional().describe("Why the request was rejected"),
});

export const PresenceUpdatedEventSchema = z.object({
  userId: z.string().describe("User whose live presence changed"),
  nowPlaying: PresenceNowPlayingSchema.nullable(),
});

export type IPresenceRoomRequest = z.infer<typeof PresenceRoomRequestSchema>;
export type IPresenceRoomResponse = z.infer<typeof PresenceRoomResponseSchema>;
export type IPresenceUpdatedEvent = z.infer<typeof PresenceUpdatedEventSchema>;

export type IPresenceServerEvents = {
  [PresenceSocketEvent.UPDATED]: (event: IPresenceUpdatedEvent) => void;
};

type IPresenceRoomHandler = (
  request: IPresenceRoomRequest,
  ack?: (response: IPresenceRoomResponse) => void
) => void;

export type IPresenceClientEvents = {
  [PresenceSocketEvent.FOLLOW]: IPresenceRoomHandler;
  [PresenceSocketEvent.UNFOLLOW]: IPresenceRoomHandler;
};
