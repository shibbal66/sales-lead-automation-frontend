import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
const summary = vi.hoisted(() => vi.fn());
vi.mock("@/services/campaign/linkedHelperServices", () => ({
  getLinkedHelperConnectionSummary: summary,
}));
vi.mock("@/store/auth/authStore", () => ({
  useAuthStore: (selector: (state: unknown) => unknown) =>
    selector({ user: { id: "user" } }),
}));
import { LinkedinAccountsCard } from "@/components/settings/linkedin-accounts-card";
afterEach(cleanup);
beforeEach(() => summary.mockReset());
it("shows saved campaign count without claiming a verified connection", async () => {
  summary.mockResolvedValue({
    configured_campaigns: 2,
    workflow_status: "unverified",
  });
  render(
    <MemoryRouter>
      <LinkedinAccountsCard />
    </MemoryRouter>,
  );
  expect(
    await screen.findByText("2 campaign webhooks saved"),
  ).toBeInTheDocument();
  expect(
    screen.getByText(/Live Linked Helper workflow status is unverified/),
  ).toBeInTheDocument();
});
it("shows an unavailable state on failure and can refresh to a genuine empty status", async () => {
  summary.mockRejectedValueOnce(new Error("offline"));
  render(
    <MemoryRouter>
      <LinkedinAccountsCard />
    </MemoryRouter>,
  );
  await screen.findByText("Webhook status unavailable");
  summary.mockResolvedValue({
    configured_campaigns: 0,
    workflow_status: "unverified",
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Refresh LinkedIn status" }),
  );
  expect(
    await screen.findByText("No campaign webhooks saved"),
  ).toBeInTheDocument();
});
