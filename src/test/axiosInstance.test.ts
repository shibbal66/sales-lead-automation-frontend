import axios, { AxiosError } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TOKEN_EXPIRED_CODE } from "@/lib/authTokenErrors";

const refreshSessionMock = vi.fn();
const unregisterFcmPushTokenMock = vi.fn();
const getAuthTokenMock = vi.fn();
const getRefreshTokenMock = vi.fn();
const clearAuthStorageMock = vi.fn();
const setPendingAuthErrorMock = vi.fn();

vi.mock("@/lib/refreshSession", () => ({
  refreshSession: () => refreshSessionMock(),
}));

vi.mock("@/services/fcm/fcmPush", () => ({
  unregisterFcmPushToken: (options?: { skipAuthRefresh?: boolean }) =>
    unregisterFcmPushTokenMock(options),
}));

vi.mock("@/utils/authStorage", () => ({
  getAuthToken: () => getAuthTokenMock(),
  getRefreshToken: () => getRefreshTokenMock(),
  clearAuthStorage: () => clearAuthStorageMock(),
  setPendingAuthError: (message: string) => setPendingAuthErrorMock(message),
}));

vi.mock("@/lib/apiToast", () => ({
  getApiErrorMessage: (error: unknown) =>
    error instanceof Error ? error.message : "Session expired",
  setSuppressApiErrorToasts: vi.fn(),
}));

describe("axiosInstance TOKEN_EXPIRED handling", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
    getAuthTokenMock.mockReturnValue("expired-access");
    getRefreshTokenMock.mockReturnValue("valid-refresh");
    refreshSessionMock.mockReset();
    unregisterFcmPushTokenMock.mockResolvedValue(undefined);
    vi.stubGlobal("location", { href: "" });
  });

  it("refreshes and retries billing subscription on TOKEN_EXPIRED", async () => {
    refreshSessionMock.mockResolvedValue("new-access");

    const adapter = vi
      .fn()
      .mockRejectedValueOnce({
        response: {
          status: 401,
          data: {
            success: false,
            message: "Access token expired. Please login again.",
            code: TOKEN_EXPIRED_CODE,
          },
        },
        config: { url: "/billing/subscription", headers: {} },
      } as AxiosError)
      .mockResolvedValueOnce({
        data: { success: true, data: { subscription: { id: "sub_1" } } },
        status: 200,
        config: { url: "/billing/subscription" },
        headers: {},
        statusText: "OK",
      });

    const { default: axiosInstance } = await import("@/lib/axiosInstance");
    axiosInstance.defaults.adapter =
      adapter as typeof axiosInstance.defaults.adapter;

    const response = await axiosInstance.get("/billing/subscription");

    expect(refreshSessionMock).toHaveBeenCalledOnce();
    expect(adapter).toHaveBeenCalledTimes(2);
    expect(response.data.success).toBe(true);
    expect(unregisterFcmPushTokenMock).not.toHaveBeenCalled();
  });

  it("forces logout when refresh token is missing", async () => {
    getRefreshTokenMock.mockReturnValue(null);

    const adapter = vi.fn().mockRejectedValue({
      response: {
        status: 401,
        data: {
          success: false,
          message: "Access token expired. Please login again.",
          code: TOKEN_EXPIRED_CODE,
        },
      },
      config: { url: "/billing/subscription", headers: {} },
    } as AxiosError);

    const { default: axiosInstance } = await import("@/lib/axiosInstance");
    axiosInstance.defaults.adapter =
      adapter as typeof axiosInstance.defaults.adapter;

    await expect(
      axiosInstance.get("/billing/subscription"),
    ).rejects.toBeDefined();

    expect(refreshSessionMock).not.toHaveBeenCalled();
    expect(unregisterFcmPushTokenMock).toHaveBeenCalledWith({
      skipAuthRefresh: true,
    });
    expect(clearAuthStorageMock).toHaveBeenCalledOnce();
    expect(window.location.href).toBe("/login");
  });

  it("forces logout after refresh failure without deadlocking on push unregister", async () => {
    refreshSessionMock.mockRejectedValue(new Error("Refresh token expired"));

    const adapter = vi.fn().mockRejectedValue({
      response: {
        status: 401,
        data: {
          success: false,
          message: "Access token expired. Please login again.",
          code: TOKEN_EXPIRED_CODE,
        },
      },
      config: { url: "/billing/subscription", headers: {} },
    } as AxiosError);

    const { default: axiosInstance } = await import("@/lib/axiosInstance");
    axiosInstance.defaults.adapter =
      adapter as typeof axiosInstance.defaults.adapter;

    await expect(axiosInstance.get("/billing/subscription")).rejects.toThrow(
      "Refresh token expired",
    );

    expect(refreshSessionMock).toHaveBeenCalledOnce();
    expect(unregisterFcmPushTokenMock).toHaveBeenCalledWith({
      skipAuthRefresh: true,
    });
    expect(clearAuthStorageMock).toHaveBeenCalledOnce();
    expect(window.location.href).toBe("/login");
  });
});

it("refreshes protected requests when TOKEN_EXPIRED arrives in an HTTP 200 body", async () => {
  vi.resetModules();
  vi.clearAllMocks();
  getAuthTokenMock.mockReturnValue("old-access");
  getRefreshTokenMock.mockReturnValue("refresh");
  refreshSessionMock.mockResolvedValue("new-access");
  const adapter = vi
    .fn()
    .mockImplementationOnce(async (config) => ({
      status: 200,
      statusText: "OK",
      headers: {},
      config,
      data: { success: false, code: "TOKEN_EXPIRED" },
    }))
    .mockImplementationOnce(async (config) => ({
      status: 200,
      statusText: "OK",
      headers: {},
      config,
      data: { success: true },
    }));
  const { default: client } = await import("@/lib/axiosInstance");
  client.defaults.adapter = adapter;
  expect((await client.get("/auth/google/status")).data.success).toBe(true);
  expect(refreshSessionMock).toHaveBeenCalledOnce();
  expect(adapter).toHaveBeenCalledTimes(2);
});

it("redirects even if push cleanup never completes", async () => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubGlobal("location", { href: "" });
  getAuthTokenMock.mockReturnValue("expired-access");
  getRefreshTokenMock.mockReturnValue("expired-refresh");
  refreshSessionMock.mockRejectedValue(new Error("Refresh token has expired"));
  unregisterFcmPushTokenMock.mockImplementation(() => new Promise(() => {}));
  const { default: client } = await import("@/lib/axiosInstance");
  client.defaults.adapter = async (config) => {
    throw new AxiosError("Expired", "ERR_BAD_REQUEST", config, undefined, {
      config, status: 401, statusText: "Unauthorized", headers: {},
      data: { code: "TOKEN_EXPIRED" },
    });
  };
  await expect(client.get("/user/me")).rejects.toThrow("Refresh token has expired");
  expect(clearAuthStorageMock).toHaveBeenCalledOnce();
  expect(window.location.href).toBe("/login");
});
