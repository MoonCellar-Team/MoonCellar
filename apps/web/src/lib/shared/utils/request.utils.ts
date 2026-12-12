import axios, { AxiosError, isAxiosError } from "axios";

export const isAbortedRequest = (error: unknown) =>
  isAxiosError(error) &&
  (axios.isCancel(error) || error.code === AxiosError.ECONNABORTED);
