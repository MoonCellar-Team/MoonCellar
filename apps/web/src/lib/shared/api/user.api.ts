import { API_URL } from "@/src/lib/shared/constants";
import { IUser } from "@/src/lib/shared/types/auth.type";
import {
  IDeleteAccountRequest,
  IGetFavoriteCharactersResponse,
  IGetUserLoginsResponse,
  ISearchUsersRequest,
  ISearchUsersResponse,
  IUpdateFavoriteCharactersResponse,
  IUpdateFavoritesResponse,
  IUpdateUserDisplayNameRequest,
  IUpdateUserSettingsRequest,
  IRaConnectResponse,
  IRaUserGame,
} from "@mooncellar/schemas";
import {
  CategoriesType,
  IFollowers,
  IFollowings,
  ILogs,
  IUserFilter,
  IUserGames,
  IUserPreset,
} from "@/src/lib/shared/types/user.type";
import agent from "./agent.api";

const USER_URL = `${API_URL}/user`;

const getById = (id: string) => {
  return agent.get<IUser>(`${USER_URL}/${id}`);
};

const getByString = (searchString: string) => {
  return agent.get<IUser>(`${USER_URL}/search?searchString=${searchString}`);
};

const getLogins = () => {
  return agent.get<IGetUserLoginsResponse>(`${USER_URL}/logins`);
};

const addAvatar = (id: string, file: File) => {
  const formData = new FormData();

  formData.append("file", file);

  return agent.patch<string>(`${USER_URL}/avatar`, formData, {
    params: { userId: id },
    headers: { "Content-Type": "multipart/form-data" },
  });
};

const addBackground = (id: string, file: File) => {
  const formData = new FormData();

  formData.append("file", file);

  return agent.patch<IUser>(`${USER_URL}/background`, formData, {
    params: { userId: id },
    headers: { "Content-Type": "multipart/form-data" },
  });
};

const getUserGames = (id: string, category: CategoriesType) => {
  return agent.get<IUserGames>(`${USER_URL}/games/${id}?category=${category}`);
};

const getUserFollowings = (userId: string) => {
  return agent.get<IFollowings>(`${USER_URL}/followings/${userId}`);
};

const getUserFollowers = (userId: string) => {
  return agent.get<IFollowers>(`${USER_URL}/followers/${userId}`);
};

const getUserLogs = (
  userId: string,
  params: { page?: number; take?: number }
) => {
  return agent.get<{ results: ILogs[]; total: number }>(
    `${USER_URL}/logs/${userId}`,
    { params }
  );
};

const removeUserLog = (userId: string, _id: string) => {
  return agent.delete(`${USER_URL}/logs`, { params: { userId, _id } });
};

const addUserFollowing = (userId: string, followingId: string) => {
  return agent.patch<IFollowings>(
    `${USER_URL}/followings/${userId}/${followingId}`
  );
};

const removeUserFollowing = (userId: string, followingId: string) => {
  return agent.delete<IFollowings>(
    `${USER_URL}/followings/${userId}/${followingId}`
  );
};

const addFilter = (userId: string, filter: IUserFilter) => {
  return agent.put<Pick<IUser, "_id" | "filters">>(
    `${USER_URL}/filters/${userId}`,
    filter
  );
};

const removeFilter = (userId: string, name: string) => {
  return agent.delete<Pick<IUser, "_id" | "filters">>(
    `${USER_URL}/filters/${userId}`,
    { params: { name } }
  );
};

const getFilters = (userId: string) => {
  return agent.get<Pick<IUser, "_id" | "filters">>(
    `${USER_URL}/filters/${userId}`
  );
};

const addPreset = (userId: string, preset: IUserPreset) => {
  return agent.put<Pick<IUser, "_id" | "presets">>(
    `${USER_URL}/presets/${userId}`,
    preset
  );
};

const removePreset = (userId: string, name: string) => {
  return agent.delete<Pick<IUser, "_id" | "presets">>(
    `${USER_URL}/presets/${userId}`,
    { params: { name } }
  );
};

const getPresets = (userId: string) => {
  return agent.get<Pick<IUser, "_id" | "presets">>(
    `${USER_URL}/presets/${userId}`
  );
};

const updateDescription = (
  userId: string,
  descriptionDto: { description: string }
) => {
  return agent.patch<IUser>(
    `${USER_URL}/description/${userId}`,
    descriptionDto
  );
};

const updateDisplayName = (
  userId: string,
  displayNameDto: IUpdateUserDisplayNameRequest
) => {
  return agent.patch<IUser>(
    `${USER_URL}/display-name/${userId}`,
    displayNameDto
  );
};

const updateSettings = (
  userId: string,
  settingsDto: IUpdateUserSettingsRequest
) => {
  return agent.patch<IUser>(`${USER_URL}/settings/${userId}`, settingsDto);
};

const connectRa = (username: string) =>
  agent.post<IRaConnectResponse>(`${USER_URL}/ra/connect`, { username });

const verifyRa = () =>
  agent.post<{ username: string }>(`${USER_URL}/ra/verify`);

const syncRa = () =>
  agent.post<{
    awards: number;
    syncedAt: string;
    created: number;
    upgraded: number;
  }>(`${USER_URL}/ra/sync`);

const getRaGames = (userId: string) =>
  agent.get<IRaUserGame[]>(`${USER_URL}/ra/${userId}/games`);

const syncRaPlaythroughs = () =>
  agent.post<{ created: number; upgraded: number }>(
    `${USER_URL}/ra/playthroughs/sync`
  );

const disconnectRa = () => agent.delete(`${USER_URL}/ra`);

const getFavorites = (userId: string) => {
  return agent.get<IUpdateFavoritesResponse>(`${USER_URL}/${userId}/favorites`);
};

const updateFavorites = (userId: string, gameIds: string[]) => {
  return agent.patch<IUpdateFavoritesResponse>(
    `${USER_URL}/${userId}/favorites`,
    { gameIds }
  );
};

const addFavorite = (userId: string, gameId: string) => {
  return agent.post<IUpdateFavoritesResponse>(
    `${USER_URL}/${userId}/favorites/${gameId}`,
    {}
  );
};

const removeFavorite = (userId: string, gameId: string) => {
  return agent.delete<IUpdateFavoritesResponse>(
    `${USER_URL}/${userId}/favorites/${gameId}`
  );
};

const getFavoriteCharacters = (userId: string) => {
  return agent.get<IGetFavoriteCharactersResponse>(
    `${USER_URL}/${userId}/favorite-characters`
  );
};

const updateFavoriteCharacters = (userId: string, characterIds: string[]) => {
  return agent.patch<IUpdateFavoriteCharactersResponse>(
    `${USER_URL}/${userId}/favorite-characters`,
    { characterIds }
  );
};

const addFavoriteCharacter = (userId: string, characterId: string) => {
  return agent.post<IUpdateFavoriteCharactersResponse>(
    `${USER_URL}/${userId}/favorite-characters/${characterId}`
  );
};

const removeFavoriteCharacter = (userId: string, characterId: string) => {
  return agent.delete<IUpdateFavoriteCharactersResponse>(
    `${USER_URL}/${userId}/favorite-characters/${characterId}`
  );
};

const searchUsers = (params: ISearchUsersRequest) => {
  return agent.get<ISearchUsersResponse>(`${API_URL}/users/search`, {
    params,
  });
};

const updateUserTime = (userId: string) => {
  return agent.patch<IUser>(`${USER_URL}/profile-time/${userId}`);
};

const deleteAccount = (userId: string, body: IDeleteAccountRequest) => {
  return agent.delete<{ success: boolean }>(`${USER_URL}/account/${userId}`, {
    data: body,
  });
};

export const userAPI = {
  getById,
  getByString,
  getLogins,
  addAvatar,
  addBackground,
  getUserGames,
  getUserFollowings,
  getUserFollowers,
  addUserFollowing,
  removeUserFollowing,
  getUserLogs,
  removeUserLog,
  addFilter,
  removeFilter,
  getFilters,
  updateDescription,
  updateDisplayName,
  connectRa,
  verifyRa,
  syncRa,
  getRaGames,
  syncRaPlaythroughs,
  disconnectRa,
  addPreset,
  removePreset,
  getPresets,
  updateUserTime,
  updateSettings,
  getFavorites,
  updateFavorites,
  addFavorite,
  removeFavorite,
  getFavoriteCharacters,
  updateFavoriteCharacters,
  addFavoriteCharacter,
  removeFavoriteCharacter,
  searchUsers,
  deleteAccount,
};
