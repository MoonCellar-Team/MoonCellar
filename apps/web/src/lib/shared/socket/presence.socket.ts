import { io, type Socket } from "socket.io-client";
import {
  PRESENCE_SOCKET_NAMESPACE,
  PresenceSocketEvent,
  type IPresenceClientEvents,
  type IPresenceNowPlaying,
  type IPresenceServerEvents,
} from "@mooncellar/schemas";
import { API_URL } from "@/src/lib/shared/constants";

export type IPresenceSocket = Socket<
  IPresenceServerEvents,
  IPresenceClientEvents
>;

type PresenceListener = (nowPlaying: IPresenceNowPlaying | null) => void;

let presenceSocket: IPresenceSocket | undefined;
const listeners = new Map<string, Set<PresenceListener>>();

const notifyListeners = (
  userId: string,
  nowPlaying: IPresenceNowPlaying | null
) => {
  listeners.get(userId)?.forEach((listener) => listener(nowPlaying));
};

const emitFollow = (socket: IPresenceSocket, userId: string) => {
  socket.emit(PresenceSocketEvent.FOLLOW, { userId }, (response) => {
    if (response?.ok && response.nowPlaying !== undefined) {
      notifyListeners(userId, response.nowPlaying);
    }
  });
};

export const getPresenceSocket = () => {
  if (presenceSocket) return presenceSocket;

  const socket: IPresenceSocket = io(`${API_URL}${PRESENCE_SOCKET_NAMESPACE}`, {
    autoConnect: false,
  });

  socket.on("connect", () => {
    listeners.forEach((_set, userId) => emitFollow(socket, userId));
  });

  socket.on(PresenceSocketEvent.UPDATED, ({ userId, nowPlaying }) => {
    notifyListeners(userId, nowPlaying);
  });

  presenceSocket = socket;
  return socket;
};

export const followPresence = (
  userId: string,
  listener: PresenceListener
) => {
  const socket = getPresenceSocket();
  let userListeners = listeners.get(userId);
  const isFirst = !userListeners || userListeners.size === 0;

  if (!userListeners) {
    userListeners = new Set<PresenceListener>();
    listeners.set(userId, userListeners);
  }
  userListeners.add(listener);

  if (!socket.active) {
    socket.connect();
  } else if (socket.connected && isFirst) {
    emitFollow(socket, userId);
  }

  return () => {
    const set = listeners.get(userId);
    if (!set) return;

    set.delete(listener);
    if (set.size > 0) return;

    listeners.delete(userId);

    if (!listeners.size) {
      socket.disconnect();
      return;
    }

    socket.emit(PresenceSocketEvent.UNFOLLOW, { userId });
  };
};
