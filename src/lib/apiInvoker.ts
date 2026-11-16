import { CanceledError } from "axios";
import { getSessionGeneration } from "@/lib/sessionStores";
import axiosInstance from "./axiosInstance";
import type { AuthAwareAxiosRequestConfig } from "./authTokenErrors";

export type ApiInvokerOptions = {
  skipAuthRefresh?: boolean;
  timeoutMs?: number;
};

async function apiInvoker<T>(
  url: string,
  method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH",
  data?: object,
  params?: object,
  options?: ApiInvokerOptions,
): Promise<T> {
  const generation = getSessionGeneration();
  const config: AuthAwareAxiosRequestConfig = { url, method, data, params };
  if (options?.timeoutMs !== undefined) config.timeout = options.timeoutMs;
  if (options?.skipAuthRefresh) {
    config._skipAuthRefresh = true;
  }
  const response = await axiosInstance(config);
  if (generation !== getSessionGeneration())
    throw new CanceledError("Session changed");
  return response.data;
}

export default apiInvoker;
