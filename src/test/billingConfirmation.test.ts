import { it, expect, vi, afterEach } from "vitest";
const api = vi.hoisted(() => vi.fn());
const save = vi.hoisted(() => vi.fn());
vi.mock("@/services/billing/billingServices", () => ({
  getBillingSubscription: api,
}));
vi.mock("@/store/billing/billingStore", () => ({
  useBillingStore: {
    getState: () => ({
      setSubscription: save,
      fetchBillingQuota: vi.fn().mockResolvedValue(undefined),
    }),
  },
}));
import { refreshBillingAfterStripeReturn } from "@/lib/billingReturn";
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});
it("waits for webhook-backed activation instead of confirming a pending plan", async () => {
  vi.useFakeTimers();
  api
    .mockResolvedValueOnce({
      success: true,
      data: { subscription: { status: "incomplete" } },
    })
    .mockResolvedValueOnce({
      success: true,
      data: {
        subscription: {
          status: "active",
          stripeSubscriptionId: "sub_confirmed",
        },
      },
    });
  const promise = refreshBillingAfterStripeReturn();
  await vi.advanceTimersByTimeAsync(2000);
  expect(await promise).toBe(true);
  expect(save).toHaveBeenCalledOnce();
});
it("does not confirm payment when server checks fail", async () => {
  api.mockRejectedValueOnce(new Error("network down"));
  await expect(refreshBillingAfterStripeReturn()).rejects.toThrow(
    "network down",
  );
  expect(save).not.toHaveBeenCalled();
});
it("returns pending after bounded polling and cancels on unmount", async () => {
  vi.useFakeTimers();
  api.mockResolvedValue({
    success: true,
    data: { subscription: { status: "active", stripeSubscriptionId: null } },
  });
  const promise = refreshBillingAfterStripeReturn();
  await vi.advanceTimersByTimeAsync(8000);
  expect(await promise).toBe(false);
  const controller = new AbortController();
  controller.abort();
  expect(await refreshBillingAfterStripeReturn(controller.signal)).toBe(false);
});
