import { getSessionGeneration, onSessionReset } from "@/lib/sessionStores";
import axios, {
  CanceledError,
  type AxiosInstance,
  type AxiosError,
} from "axios";
import {
  clearAuthStorage,
  getAuthToken,
  getRefreshToken,
  setPendingAuthError,
} from "@/utils/authStorage";
import { refreshSession } from "@/lib/refreshSession";
import { getApiErrorMessage, setSuppressApiErrorToasts } from "@/lib/apiToast";
import {
  isAuthEndpoint,
  isTokenExpiredPayload,
  shouldRefreshAccessToken,
  tokenExpiredResponseToAxiosError,
  type AuthAwareAxiosRequestConfig,
} from "@/lib/authTokenErrors";

const LOGIN_PATH = "/login";

type RetryableAxiosRequestConfig = AuthAwareAxiosRequestConfig & {
  _retry?: boolean;
};

type QueueItem = {
  resolve: (value?: unknown) => void;
  reject: (reason?: unknown) => void;
};

let isRefreshing = false;
let isHandlingAuthFailure = false;
let failedQueue: QueueItem[] = [];

const processQueue = (error: unknown = null, token: string | null = null) => {
  failedQueue.forEach((promise) => {
    if (error != null) {
      promise.reject(error);
    } else {
      promise.resolve(token);
    }
  });
  failedQueue = [];
};

onSessionReset(() => {
  processQueue(new CanceledError("Session changed"));
  isRefreshing = false;
});

const setAuthorizationHeader = (
  request: AuthAwareAxiosRequestConfig,
  token: string,
) => {
  request.headers ??= {};
  request.headers.Authorization = `Bearer ${token}`;
};

const handleRefreshFailure = async (refreshError: unknown) => {
  if (isHandlingAuthFailure) return;

  isHandlingAuthFailure = true;
  setSuppressApiErrorToasts(true);
  processQueue(refreshError, null);

  try {
    // Push cleanup must never delay clearing an expired session or navigation.
    void import("@/services/fcm/fcmPush").then(({ unregisterFcmPushToken }) =>
      unregisterFcmPushToken({ skipAuthRefresh: true }),
    ).catch(() => undefined);
    clearAuthStorage();
    setPendingAuthError(getApiErrorMessage(refreshError));
    window.location.href = LOGIN_PATH;
  } finally {
    isHandlingAuthFailure = false;
  }
};

const axiosInstance: AxiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  timeout: 30000,
  withCredentials: true,
});

axiosInstance.interceptors.request.use(
  (config) => {
    const aware = config as AuthAwareAxiosRequestConfig;
    aware._sessionGeneration ??= getSessionGeneration();
    if (aware._sessionGeneration !== getSessionGeneration())
      throw new CanceledError("Session changed");
    const token = getAuthToken();
    if (token) {
      setAuthorizationHeader(config, token);
    }
    return config;
  },
  (error) => Promise.reject(error),
);

axiosInstance.interceptors.response.use((response) => {
  const generation = (response.config as AuthAwareAxiosRequestConfig)
    ?._sessionGeneration;
  if (generation !== undefined && generation !== getSessionGeneration())
    throw new CanceledError("Session changed");
  if (
    isTokenExpiredPayload(response.data) &&
    !isAuthEndpoint(response.config?.url)
  ) {
    return Promise.reject(tokenExpiredResponseToAxiosError(response));
  }
  return response;
});

axiosInstance.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as
      | RetryableAxiosRequestConfig
      | undefined;

    if (
      originalRequest?._sessionGeneration !== undefined &&
      originalRequest._sessionGeneration !== getSessionGeneration()
    )
      return Promise.reject(new CanceledError("Session changed"));

    if (originalRequest && !originalRequest._skipAuthRefresh &&
        !isAuthEndpoint(originalRequest.url) &&
        (error.response?.data as { code?: string })?.code === "INVALID_ACCESS_TOKEN") {
      await handleRefreshFailure(error);
      return Promise.reject(error);
    }

    if (originalRequest && shouldRefreshAccessToken(error, originalRequest)) {
      if (originalRequest._retry) {
        isRefreshing = false;
        await handleRefreshFailure(error);
        return Promise.reject(error);
      }

      if (!getRefreshToken()) {
        await handleRefreshFailure(new Error("No refresh token available"));
        return Promise.reject(error);
      }

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest._retry = true;
            setAuthorizationHeader(originalRequest, token as string);
            return axiosInstance(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const newAccessToken = await refreshSession();
        setAuthorizationHeader(originalRequest, newAccessToken);
        processQueue(null, newAccessToken);
        return axiosInstance(originalRequest);
      } catch (refreshError) {
        isRefreshing = false;
        if (
          originalRequest._sessionGeneration === undefined ||
          originalRequest._sessionGeneration === getSessionGeneration()
        )
          await handleRefreshFailure(refreshError);
        else processQueue(new CanceledError("Session changed"));
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  },
);

export default axiosInstance;
