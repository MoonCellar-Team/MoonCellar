import { API_URL } from "@/src/lib/shared/constants";
import { IGameResponse, IRole } from "@mooncellar/schemas";
import { IAdminUser } from "@/src/lib/shared/types/auth.type";
import agent from "./agent.api";

const ADMIN_URL = `${API_URL}/admin`;

const getUsers = () => {
  return agent.get<IAdminUser[]>(`${ADMIN_URL}/users`);
};

const getUserById = (id: string) => {
  return agent.get(`${ADMIN_URL}/users/${id}`);
};

const addUserRole = (userId: string, role: IRole) => {
  return agent.patch(`${ADMIN_URL}/users/${userId}/role/${role}`);
};

const removeUserRole = (userId: string, role: IRole) => {
  return agent.delete(`${ADMIN_URL}/users/${userId}/role/${role}`);
};

const deleteUser = (userId: string) => {
  return agent.delete(`${ADMIN_URL}/users/${userId}`);
};

export const adminUsersApi = {
  getUsers,
  getUserById,
  addUserRole,
  removeUserRole,
  deleteUser,
};

export const adminGamesApi = {
  getGameById: (id: string) =>
    agent.get<IGameResponse>(`${ADMIN_URL}/games/${id}`),
};
