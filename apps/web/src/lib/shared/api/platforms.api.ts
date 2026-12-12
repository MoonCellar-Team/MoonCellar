import { type AxiosRequestConfig } from "axios";
import { API_URL } from "@/src/lib/shared/constants";
import { IPlatform, IPlatformOption } from "@mooncellar/schemas";
import agent from "./agent.api";

const PLATFORM_API = `${API_URL}/platforms`;

const getAll = () => {
  return agent.get<IPlatform[]>(`${PLATFORM_API}`);
};

const getOptions = (config?: AxiosRequestConfig) => {
  return agent.get<IPlatformOption[]>(`${PLATFORM_API}/options`, config);
};

export const platformsAPI = {
  getAll,
  getOptions,
};
