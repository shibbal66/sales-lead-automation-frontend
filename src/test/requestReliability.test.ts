import { beforeEach, expect, it, vi } from "vitest";
import { resetSessionStores } from "@/lib/sessionStores";
import { useLeadStore } from "@/store/lead/leadStore";
import { useMeetingsStore } from "@/store/meetings/meetingsStore";
import { getLeads } from "@/services/lead/leadServices";
import { getMeetings } from "@/services/meetings/meetingServices";
vi.mock("@/services/lead/leadServices", () => ({ getLeads: vi.fn(), getLeadById: vi.fn() }));
vi.mock("@/services/meetings/meetingServices", () => ({ getMeetings: vi.fn() }));
vi.mock("@/lib/apiToast", () => ({ showApiErrorToast: vi.fn(), showApiSuccessToast: vi.fn() }));
beforeEach(() => { vi.clearAllMocks(); resetSessionStores(); });
it("does not replace newer lead results with a slow older response", async () => {
  let finish: (value: unknown) => void;
  vi.mocked(getLeads).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  vi.mocked(getLeads).mockResolvedValueOnce({ success: true, data: [], pagination: { page: 2, limit: 20, total: 40, totalPages: 2 } } as never);
  const older = useLeadStore.getState().fetchLeads({ page: 1 });
  await useLeadStore.getState().fetchLeads({ page: 2 });
  finish!({ success: true, data: [], pagination: { page: 1, limit: 20, total: 40, totalPages: 2 } });
  await older;
  expect(useLeadStore.getState().page).toBe(2);
});
it("loads every meeting page for calendar navigation", async () => {
  vi.mocked(getMeetings).mockResolvedValueOnce({ success: true, data: [], pagination: { page: 1, limit: 20, total: 21, totalPages: 2 } } as never);
  vi.mocked(getMeetings).mockResolvedValueOnce({ success: true, data: [], pagination: { page: 2, limit: 20, total: 21, totalPages: 2 } } as never);
  await useMeetingsStore.getState().fetchCalendarMeetings();
  expect(getMeetings).toHaveBeenCalledTimes(2);
  expect(getMeetings).toHaveBeenLastCalledWith({ page: 2, limit: 20 });
  expect(useMeetingsStore.getState().calendarHydrated).toBe(true);
});
