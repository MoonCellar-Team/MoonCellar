import { jwtDecode } from "jwt-decode";

export const isTokenExpired = (time: number): boolean => {
  const currentTime = Math.floor(Date.now() / 1000);
  return time < currentTime;
};

interface ITokenRoles {
  roles?: string[];
}

export const isAdminToken = (token: string): boolean => {
  try {
    return !!jwtDecode<ITokenRoles>(token).roles?.includes("admin");
  } catch {
    return false;
  }
};
