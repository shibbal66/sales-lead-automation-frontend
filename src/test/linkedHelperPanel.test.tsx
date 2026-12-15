import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
const mocks = vi.hoisted(() => ({
  config: vi.fn(),
  save: vi.fn(),
  enroll: vi.fn(),
  history: vi.fn(),
  leadStatuses: vi.fn(),
  leads: vi.fn(),
  user: { id: "user-a" },
}));
vi.mock("@/services/campaign/linkedHelperServices", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/services/campaign/linkedHelperServices")
  >()),
  getLinkedHelperConfiguration: mocks.config,
  saveLinkedHelperConfiguration: mocks.save,
  enrollLinkedHelperLeads: mocks.enroll,
  getLinkedHelperEnrollments: mocks.history,
  getLinkedHelperLeadStatuses: mocks.leadStatuses,
}));
vi.mock("@/services/campaign/campaignServices", () => ({
  getCampaignLeads: mocks.leads,
}));
vi.mock("@/store/auth/authStore", () => ({
  useAuthStore: (selector: (state: unknown) => unknown) =>
    selector({ user: mocks.user }),
}));
import { LinkedHelperPanel } from "@/components/campaigns/linked-helper-panel";
const lead = { id: "lead-1", lead_name: "Jane Doe", lead_company: "Acme" };
function open() {
  const view = render(<LinkedHelperPanel campaignId="campaign-a" />);
  fireEvent.click(screen.getByRole("button", { name: "Open Linked Helper" }));
  return view;
}
async function ready() {
  await screen.findByText("Webhook saved · workflow unverified");
}
beforeEach(() => {
  vi.resetAllMocks();
  mocks.user.id = "user-a";
  mocks.config.mockResolvedValue({ configured: true });
  mocks.save.mockResolvedValue({ configured: true });
  mocks.leads.mockResolvedValue({
    success: true,
    data: [lead],
    pagination: { total: 1 },
  });
  mocks.history.mockResolvedValue({
    enrollments: [],
    total: 0,
    page: 1,
    limit: 20,
  });
  mocks.leadStatuses.mockResolvedValue({ statuses: {} });
  mocks.enroll.mockResolvedValue({
    results: [{ campaign_lead_id: lead.id, status: "accepted" }],
  });
});
afterEach(cleanup);
it("loads only when opened and disables enrollment until configured", async () => {
  mocks.config.mockResolvedValue({ configured: false });
  render(<LinkedHelperPanel campaignId="campaign-a" />);
  expect(mocks.config).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Open Linked Helper" }));
  await screen.findByText("Webhook not configured");
  expect(screen.getByRole("checkbox")).toBeDisabled();
  expect(screen.getByRole("button", { name: "Enroll 0 leads" })).toBeDisabled();
});
it("saves a masked webhook and clears the secret afterward", async () => {
  open();
  await ready();
  const input = screen.getByLabelText("Replace campaign webhook");
  expect(input).toHaveAttribute("type", "password");
  fireEvent.change(input, {
    target: { value: "https://hooks.linkedhelper.com/secret" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save webhook" }));
  await screen.findByText(
    "Linked Helper webhook saved. Workflow connectivity has not been verified.",
  );
  expect(mocks.save).toHaveBeenCalledWith(
    "campaign-a",
    "https://hooks.linkedhelper.com/secret",
  );
  expect(input).toHaveValue("");
});
it("validates webhook URLs before sending them", async () => {
  open();
  await ready();
  fireEvent.change(screen.getByLabelText("Replace campaign webhook"), {
    target: { value: "https://evil.test/hook" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save webhook" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "HTTPS webhook URL",
  );
  expect(mocks.save).not.toHaveBeenCalled();
});
it("submits selected leads and personal messages without claiming message delivery", async () => {
  open();
  await ready();
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.change(screen.getByLabelText("Optional message for Jane Doe"), {
    target: { value: " Hello Jane " },
  });
  fireEvent.click(screen.getByRole("button", { name: "Enroll 1 lead" }));
  await screen.findByRole("region", { name: "Latest enrollment results" });
  expect(mocks.enroll).toHaveBeenCalledExactlyOnceWith("campaign-a", [
    { campaign_lead_id: "lead-1", message: "Hello Jane" },
  ]);
  expect(
    within(
      screen.getByRole("region", { name: "Latest enrollment results" }),
    ).getByText("Enrollment accepted"),
  ).toBeInTheDocument();
  expect(screen.getByRole("checkbox")).toBeDisabled();
  expect(
    screen.getByText(/Message delivery is tracked in Linked Helper/, {
      selector: '[role="status"]',
    }),
  ).toBeInTheDocument();
});
it("starts the message from the lead email and sends the customized text", async () => {
  mocks.leads.mockResolvedValue({
    success: true,
    data: [
      {
        ...lead,
        mail_template: "Subject: Quick idea\n\nHi Jane,\n\nEmail body.",
      },
    ],
    pagination: { total: 1 },
  });
  open();
  await ready();
  fireEvent.click(screen.getByRole("checkbox"));
  const box = screen.getByLabelText("Optional message for Jane Doe");
  expect(box).toHaveValue("Hi Jane,\n\nEmail body.");
  fireEvent.change(box, { target: { value: "Hi Jane, shorter note." } });
  fireEvent.click(screen.getByRole("button", { name: "Enroll 1 lead" }));
  await waitFor(() =>
    expect(mocks.enroll).toHaveBeenCalledWith("campaign-a", [
      { campaign_lead_id: "lead-1", message: "Hi Jane, shorter note." },
    ]),
  );
});
it("leaves an unedited email draft to the backend so it is sent in mail format", async () => {
  mocks.leads.mockResolvedValue({
    success: true,
    data: [
      {
        ...lead,
        mail_template: "Subject: Quick idea\n\nHi Jane,\n\nEmail body.",
      },
    ],
    pagination: { total: 1 },
  });
  open();
  await ready();
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Enroll 1 lead" }));
  await waitFor(() =>
    expect(mocks.enroll).toHaveBeenCalledWith("campaign-a", [
      { campaign_lead_id: "lead-1" },
    ]),
  );
});
it("releases leads that have no message or email so they can be enrolled later", async () => {
  mocks.enroll.mockResolvedValue({
    results: [{ campaign_lead_id: lead.id, status: "missing_message" }],
  });
  open();
  await ready();
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Enroll 1 lead" }));
  await screen.findByText("No message or email to send");
  await waitFor(() => expect(screen.getByRole("checkbox")).not.toBeDisabled());
});
it("omits blank messages so the backend falls back to the email text", async () => {
  open();
  await ready();
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Enroll 1 lead" }));
  await waitFor(() =>
    expect(mocks.enroll).toHaveBeenCalledWith("campaign-a", [
      { campaign_lead_id: "lead-1" },
    ]),
  );
});
it("retains uncertainty after refresh and never automatically retries failed requests", async () => {
  mocks.enroll.mockRejectedValue(new Error("network error"));
  open();
  await ready();
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Enroll 1 lead" }));
  await waitFor(() => expect(mocks.history).toHaveBeenCalledTimes(2));
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Some leads may already be enrolled",
  );
  expect(mocks.enroll).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("checkbox")).toBeDisabled();
});
it("shows history status independently of email status and suppresses repeat enrollment", async () => {
  mocks.history.mockResolvedValue({
    enrollments: [
      {
        id: "e",
        campaign_lead_id: "lead-1",
        status: "uncertain",
        created_at: "2026-11-14T09:00:00Z",
      },
    ],
    total: 21,
  });
  open();
  await ready();
  expect(screen.getByText("Enrollment uncertain")).toBeInTheDocument();
  expect(screen.getByRole("checkbox")).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Next history" }));
  await waitFor(() =>
    expect(mocks.history).toHaveBeenCalledWith("campaign-a", 2),
  );
});
it("clears selections and drafts when paging leads", async () => {
  mocks.leads.mockResolvedValue({
    success: true,
    data: [lead],
    pagination: { total: 11 },
  });
  open();
  await ready();
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Next leads" }));
  await waitFor(() =>
    expect(mocks.leads).toHaveBeenCalledWith("campaign-a", {
      page: 2,
      limit: 10,
    }),
  );
  expect(screen.getByRole("checkbox")).not.toBeChecked();
});
it("clears secret and message drafts when switching campaign or account", async () => {
  const view = open();
  await ready();
  fireEvent.change(screen.getByLabelText("Replace campaign webhook"), {
    target: { value: "secret" },
  });
  fireEvent.click(screen.getByRole("checkbox"));
  mocks.user.id = "user-b";
  view.rerender(<LinkedHelperPanel campaignId="campaign-b" />);
  await ready();
  expect(screen.getByLabelText("Replace campaign webhook")).toHaveValue("");
  expect(screen.getByRole("checkbox")).not.toBeChecked();
});
it("ignores a pending enrollment response after changing campaigns", async () => {
  let resolve!: (value: unknown) => void;
  mocks.enroll.mockReturnValue(
    new Promise((r) => {
      resolve = r;
    }),
  );
  const view = open();
  await ready();
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Enroll 1 lead" }));
  view.rerender(<LinkedHelperPanel campaignId="campaign-b" />);
  await ready();
  await act(async () =>
    resolve({ results: [{ campaign_lead_id: "lead-1", status: "accepted" }] }),
  );
  expect(
    screen.queryByRole("region", { name: "Latest enrollment results" }),
  ).not.toBeInTheDocument();
});
it("shows a load error and permits refreshing without enabling enrollment", async () => {
  mocks.config.mockRejectedValueOnce(new Error("Backend not ready"));
  open();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Backend not ready",
  );
  expect(screen.getByRole("button", { name: "Enroll 0 leads" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
  await ready();
});
it("releases invalid profiles and preserves their draft while other leads complete", async () => {
  mocks.leads.mockResolvedValue({
    success: true,
    data: [lead, { id: "lead-2", lead_name: "John" }],
    pagination: { total: 2 },
  });
  mocks.enroll.mockResolvedValue({
    results: [
      {
        campaign_lead_id: "lead-1",
        status: "invalid",
        message: "Add a valid LinkedIn URL",
      },
      { campaign_lead_id: "lead-2", status: "accepted" },
    ],
  });
  open();
  await ready();
  screen.getAllByRole("checkbox").forEach((box) => fireEvent.click(box));
  fireEvent.change(screen.getByLabelText("Optional message for Jane Doe"), {
    target: { value: "Keep draft" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Enroll 2 leads" }));
  await screen.findByText("Invalid LinkedIn profile");
  await waitFor(() =>
    expect(screen.getAllByRole("checkbox")[0]).not.toBeDisabled(),
  );
  expect(screen.getAllByRole("checkbox")[1]).toBeDisabled();
  fireEvent.click(screen.getAllByRole("checkbox")[0]);
  expect(screen.getByLabelText("Optional message for Jane Doe")).toHaveValue(
    "Keep draft",
  );
});
it("allows user-requested retries of rejected enrollments without automatic resending", async () => {
  mocks.history.mockResolvedValue({
    enrollments: [
      {
        id: "e",
        campaign_lead_id: "lead-1",
        status: "rejected",
        created_at: "2026-11-14T09:00:00Z",
      },
    ],
    total: 1,
  });
  open();
  await ready();
  expect(screen.getByRole("checkbox")).not.toBeDisabled();
  expect(mocks.enroll).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Enroll 1 lead" }));
  await waitFor(() =>
    expect(mocks.enroll).toHaveBeenCalledWith("campaign-a", [
      { campaign_lead_id: "lead-1", retry_rejected: true },
    ]),
  );
});
it("releases definitely rejected preflight requests without marking them uncertain", async () => {
  const { AxiosError } = await import("axios");
  mocks.enroll.mockRejectedValue(
    new AxiosError("Bad input", undefined, undefined, undefined, {
      status: 422,
      data: { message: "Invalid input" },
      statusText: "",
      headers: {},
      config: {} as never,
    }),
  );
  open();
  await ready();
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Enroll 1 lead" }));
  await waitFor(() => expect(mocks.history).toHaveBeenCalledTimes(2));
  expect(screen.getByRole("alert")).toHaveTextContent("Invalid input");
  expect(screen.getByRole("checkbox")).not.toBeDisabled();
});
it("disables cross-page claimed leads and warns on cross-campaign enrollments", async () => {
  mocks.leads.mockResolvedValue({
    success: true,
    data: [lead, { id: "lead-2", lead_name: "John" }],
    pagination: { total: 2 },
  });
  mocks.leadStatuses.mockResolvedValue({
    statuses: {
      "lead-1": {
        status: "accepted",
        http_status: 200,
        enrolled_in_other_campaign: false,
      },
      "lead-2": {
        status: null,
        http_status: null,
        enrolled_in_other_campaign: true,
      },
    },
  });
  open();
  await ready();
  expect(screen.getAllByRole("checkbox")[0]).toBeDisabled();
  expect(screen.getAllByRole("checkbox")[1]).not.toBeDisabled();
  expect(
    screen.getByText(/Already enrolled in another campaign/),
  ).toBeInTheDocument();
});
it("releases rate-limited leads for retry and preserves message drafts", async () => {
  mocks.enroll.mockResolvedValue({
    results: [
      {
        campaign_lead_id: "lead-1",
        status: "rate_limited",
        http_status: 429,
        retry_after_seconds: 30,
        message:
          "Linked Helper rate limit reached (HTTP 429). Wait 30s before retrying.",
      },
    ],
  });
  open();
  await ready();
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.change(screen.getByLabelText("Optional message for Jane Doe"), {
    target: { value: "Retry draft" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Enroll 1 lead" }));
  await screen.findByText("Rate limited — retry later");
  await waitFor(() => expect(screen.getByRole("checkbox")).not.toBeDisabled());
  fireEvent.click(screen.getByRole("checkbox"));
  expect(screen.getByLabelText("Optional message for Jane Doe")).toHaveValue(
    "Retry draft",
  );
});
