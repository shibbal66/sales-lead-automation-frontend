import { it, expect, vi, afterEach } from "vitest";
import { renderHook, waitFor, cleanup } from "@testing-library/react";
const api = vi.hoisted(() => vi.fn());
vi.mock("@/lib/apiInvoker", () => ({ default: api }));
vi.mock("@/store/auth/authStore", () => ({
  useAuthStore: (selector: (state: object) => unknown) =>
    selector({ user: { id: "user" } }),
}));
vi.mock("@/store/campaign/campaignStore", () => ({
  useCampaignStore: {
    getState: () => ({
      fetchCampaignById: vi.fn(),
      fetchCampaignLeads: vi.fn(),
    }),
  },
}));
import { useCampaignRun, describeCampaignRun } from "@/hooks/useCampaignRun";
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it("recovers the running job from the server after opening the page", async () => {
  api.mockResolvedValue({
    success: true,
    data: { job: { id: "manual-c", state: "active" } },
  });
  const { result } = renderHook(() => useCampaignRun("c", true));
  await waitFor(() => expect(result.current.isRunning).toBe(true));
  expect(result.current.message).toContain("running");
  expect(api).toHaveBeenCalledWith("/campaigns/c/leads/run", "GET");
});
it("shows final counts and failed run messages", () => {
  expect(
    describeCampaignRun({
      id: "c",
      state: "completed",
      result: { sent: 3, failed: 1, skipped: 0 },
    }),
  ).toContain("3 sent, 1 failed");
  expect(
    describeCampaignRun({ id: "c", state: "failed", error: "Reconnect Gmail" }),
  ).toBe("Reconnect Gmail");
});
