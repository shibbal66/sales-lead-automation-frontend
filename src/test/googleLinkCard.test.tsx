import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { GoogleLinkCard } from "@/components/auth/google-link-card";
import { getGoogleLinkStatus } from "@/services/auth/authServices";
vi.mock("@/services/auth/authServices", () => ({ getGoogleLinkStatus: vi.fn() }));
vi.mock("@/lib/apiToast", () => ({ showApiErrorToast: vi.fn() }));
beforeEach(() => vi.clearAllMocks());
it("checks live Calendar status even when profile status is stale", async () => {
  vi.mocked(getGoogleLinkStatus).mockResolvedValue({ success: true, message: "", data: { linked: true, calendarLinked: true, email: "user@example.com" } });
  render(<GoogleLinkCard linkStatus={{ linked: true, calendarLinked: false }} />);
  await screen.findByText("Gmail and Google Calendar are connected. No reconnection needed.");
  expect(getGoogleLinkStatus).toHaveBeenCalledOnce();
  expect(screen.queryByText("Enable Google Calendar")).toBeNull();
});
it("shows a retry rather than a reconnect prompt when status fails", async () => {
  vi.mocked(getGoogleLinkStatus).mockRejectedValue(new Error("Network unavailable"));
  render(<GoogleLinkCard />);
  await waitFor(() => expect(screen.getByText("Connection status unavailable")).toBeTruthy());
  expect(screen.getByText("Retry status check")).toBeTruthy();
  expect(screen.queryByText("Connect Google")).toBeNull();
});
