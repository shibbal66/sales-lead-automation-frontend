import { describe, it, expect, beforeEach, vi } from "vitest";
import { createSessionStore, resetSessionStores } from "@/lib/sessionStores";
import { getSendOutcome } from "@/lib/campaignSendOutcome";
import {
  isAuthEndpoint,
  shouldRefreshAccessToken,
} from "@/lib/authTokenErrors";
import type { SendCampaignLeadEmailsData } from "@/types/campaign";

const summary = (values: Partial<SendCampaignLeadEmailsData>) => ({
  success: true,
  data: {
    sent: 0,
    failed: 0,
    skipped: 0,
    total: 1,
    dailyLimitReached: false,
    alreadySentToday: 0,
    totalSentToday: 0,
    dailyLimit: 500,
    results: [],
    ...values,
  },
});

describe("delivery feedback", () => {
  it("reports confirmed delivery only when sent is positive", () => {
    expect(getSendOutcome(summary({ sent: 1 })).sent).toBe(true);
    expect(getSendOutcome(summary({ failed: 1 })).sent).toBe(false);
    expect(getSendOutcome(summary({ skipped: 1 })).sent).toBe(false);
  });
  it("explains quota and uncertain delivery without claiming success", () => {
    expect(
      getSendOutcome(summary({ dailyLimitReached: true })).message,
    ).toContain("No email was sent");
    expect(
      getSendOutcome(
        summary({
          results: [
            {
              campaignLeadId: "lead",
              status: "skipped",
              reason: "delivery_unconfirmed",
            },
          ],
        }),
      ).message,
    ).toContain("Check Gmail");
  });
});

it("protected OAuth status endpoints still refresh expired access tokens", () => {
  expect(isAuthEndpoint("/auth/google/status")).toBe(false);
  expect(isAuthEndpoint("https://api.example.com/api/auth/google/status")).toBe(
    false,
  );
  expect(isAuthEndpoint("/api/auth/google/callback?code=x")).toBe(true);
  expect(
    shouldRefreshAccessToken(
      { response: { status: 401, data: { code: "TOKEN_EXPIRED" } } },
      { url: "/auth/google/status" },
    ),
  ).toBe(true);
});

it("session reset removes cached domain data while preserving actions", () => {
  const store = createSessionStore<{
    records: string[];
    add: (value: string) => void;
  }>((set) => ({ records: [], add: (value) => set({ records: [value] }) }));
  store.getState().add("previous-user-private-data");
  resetSessionStores();
  expect(store.getState().records).toEqual([]);
  store.getState().add("new-user-data");
  expect(store.getState().records).toEqual(["new-user-data"]);
});

const callback = vi.hoisted(() => vi.fn());
vi.mock("@/services/auth/authServices", () => ({
  googleOAuthCallback: callback,
  getGoogleOAuthStartUrl: () => "/auth/google",
  exchangeGoogleIdToken: vi.fn(),
}));
vi.mock("@/lib/apiToast", () => ({ showApiErrorToast: vi.fn() }));

describe("Google callback", () => {
  beforeEach(() => {
    callback.mockReset();
    localStorage.clear();
    sessionStorage.clear();
  });
  it("forwards the original state together with the OAuth code", async () => {
    callback.mockResolvedValue({ success: false, message: "test" });
    const { completeGoogleOAuthFromCallback } =
      await import("@/lib/googleAuth");
    await completeGoogleOAuthFromCallback(
      new URLSearchParams({ code: "code", state: "browser-state" }),
      { setCredentials: vi.fn(), navigate: vi.fn(), onSuccessToast: vi.fn() },
    );
    expect(callback).toHaveBeenCalledWith({
      code: "code",
      state: "browser-state",
    });
  });
  it("rejects missing state without attempting code exchange", async () => {
    const { completeGoogleOAuthFromCallback } =
      await import("@/lib/googleAuth");
    await completeGoogleOAuthFromCallback(
      new URLSearchParams({ code: "code" }),
      { setCredentials: vi.fn(), navigate: vi.fn(), onSuccessToast: vi.fn() },
    );
    expect(callback).not.toHaveBeenCalled();
  });
});
