import type { OnModuleInit } from "@nestjs/common";
import {
  ConnectedSocket,
  MessageBody,
  type OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from "@nestjs/websockets";
import type { Namespace, Socket } from "socket.io";
import {
  PRESENCE_ROOMS_LIMIT,
  PRESENCE_SOCKET_NAMESPACE,
  PresenceRoomRequestSchema,
  PresenceSocketEvent,
  type IPresenceClientEvents,
  type IPresenceNowPlaying,
  type IPresenceRoomResponse,
  type IPresenceServerEvents,
} from "@mooncellar/schemas";
import { PresenceService } from "./presence.service";

type IPresenceNamespace = Namespace<
  IPresenceClientEvents,
  IPresenceServerEvents
>;

type IPresenceSocket = Socket<IPresenceClientEvents, IPresenceServerEvents>;

export const getPresenceRoom = (userId: string) => `presence:${userId}`;

@WebSocketGateway({ namespace: PRESENCE_SOCKET_NAMESPACE })
export class PresenceGateway implements OnModuleInit, OnGatewayDisconnect {
  @WebSocketServer()
  private readonly server?: IPresenceNamespace;

  private readonly socketSubscriptions = new Map<string, Set<string>>();

  constructor(private readonly presenceService: PresenceService) {}

  onModuleInit() {
    this.presenceService.setBroadcaster((userId, nowPlaying) =>
      this.emitUpdated(userId, nowPlaying)
    );
  }

  @SubscribeMessage(PresenceSocketEvent.FOLLOW)
  async follow(
    @ConnectedSocket() socket: IPresenceSocket,
    @MessageBody() payload: unknown
  ): Promise<IPresenceRoomResponse> {
    const request = PresenceRoomRequestSchema.safeParse(payload);
    if (!request.success) return { ok: false, error: "Invalid user id" };

    const { userId } = request.data;
    const room = getPresenceRoom(userId);

    if (!socket.rooms.has(room) && socket.rooms.size > PRESENCE_ROOMS_LIMIT) {
      return { ok: false, error: "Too many presence feeds followed" };
    }

    await socket.join(room);

    if (!socket.connected) {
      return { ok: false, error: "Disconnected" };
    }

    let followed = this.socketSubscriptions.get(socket.id);
    if (!followed) {
      followed = new Set<string>();
      this.socketSubscriptions.set(socket.id, followed);
    }
    if (!followed.has(userId)) {
      followed.add(userId);
      this.presenceService.addWatcher(userId);
    }

    const nowPlaying = await this.presenceService.resolveForUser(userId);
    return { ok: true, nowPlaying };
  }

  @SubscribeMessage(PresenceSocketEvent.UNFOLLOW)
  async unfollow(
    @ConnectedSocket() socket: IPresenceSocket,
    @MessageBody() payload: unknown
  ): Promise<IPresenceRoomResponse> {
    const request = PresenceRoomRequestSchema.safeParse(payload);
    if (!request.success) return { ok: false, error: "Invalid user id" };

    const { userId } = request.data;
    await socket.leave(getPresenceRoom(userId));

    const followed = this.socketSubscriptions.get(socket.id);
    if (followed?.delete(userId)) {
      this.presenceService.removeWatcher(userId);
      if (!followed.size) {
        this.socketSubscriptions.delete(socket.id);
      }
    }

    return { ok: true };
  }

  handleDisconnect(socket: IPresenceSocket) {
    const followed = this.socketSubscriptions.get(socket.id);
    if (!followed) return;

    for (const userId of followed) {
      this.presenceService.removeWatcher(userId);
    }
    this.socketSubscriptions.delete(socket.id);
  }

  emitUpdated(userId: string, nowPlaying: IPresenceNowPlaying | null) {
    this.server
      ?.to(getPresenceRoom(userId))
      .emit(PresenceSocketEvent.UPDATED, { userId, nowPlaying });
  }
}
