import { beforeEach, expect, it, vi } from "vitest";
const api = vi.hoisted(() => vi.fn());
vi.mock("@/lib/apiInvoker", () => ({ default: api }));
import {
  getLinkedHelperConfiguration,
  getLinkedHelperConnectionSummary,
  getLinkedHelperLeadStatuses,
  saveLinkedHelperConfiguration,
  enrollLinkedHelperLeads,
  getLinkedHelperEnrollments,
  validateLinkedHelperWebhook,
  linkedInMessageFromMail,
} from "@/services/campaign/linkedHelperServices";
beforeEach(() => {
  api.mockReset();
});
it("uses the backend Linked Helper paths, envelopes, and paging", async () => {
  api.mockResolvedValue({ success: true, data: { configured: true } });
  await expect(getLinkedHelperConfiguration("campaign")).resolves.toEqual({
    configured: true,
  });
  expect(api).toHaveBeenLastCalledWith(
    "/campaigns/campaign/linkedin/configuration",
    "GET",
  );
  await saveLinkedHelperConfiguration(
    "campaign",
    "https://hooks.linkedhelper.com/secret",
  );
  expect(api).toHaveBeenLastCalledWith(
    "/campaigns/campaign/linkedin/configuration",
    "PUT",
    { webhook_url: "https://hooks.linkedhelper.com/secret" },
  );
  await getLinkedHelperEnrollments("campaign", 2);
  expect(api).toHaveBeenLastCalledWith(
    "/campaigns/campaign/linkedin/enrollments",
    "GET",
    undefined,
    { page: 2, limit: 20 },
  );
});
it("passes per-lead custom messages and allows enough time for the backend batch", async () => {
  api.mockResolvedValue({ success: true, data: { results: [] } });
  const leads = [{ campaign_lead_id: "lead", message: "Hello" }];
  await enrollLinkedHelperLeads("campaign", leads);
  expect(api).toHaveBeenCalledWith(
    "/campaigns/campaign/linkedin/enroll",
    "POST",
    { leads },
    undefined,
    { timeoutMs: 180000 },
  );
});
it("does not treat unsuccessful or empty envelopes as success", async () => {
  api.mockResolvedValue({ success: false, message: "Not configured" });
  await expect(getLinkedHelperConfiguration("campaign")).rejects.toThrow(
    "Not configured",
  );
  api.mockResolvedValue({ success: true });
  await expect(getLinkedHelperConfiguration("campaign")).rejects.toThrow();
});
it("matches the backend webhook destination restrictions", () => {
  expect(
    validateLinkedHelperWebhook("https://hooks.linkedhelper.com/secret"),
  ).toBeNull();
  expect(
    validateLinkedHelperWebhook(
      "https://webhooks.us1.cdb.linkedhelper.io/webhooks/handle?token=test",
    ),
  ).toBeNull();
  for (const value of [
    "bad",
    "http://linkedhelper.com/secret",
    "https://linkedhelper.com.evil.test/",
    "https://localhost/",
    "https://user@linkedhelper.com/",
    "https://linkedhelper.com:8443/",
  ]) {
    expect(validateLinkedHelperWebhook(value)).toBeTruthy();
  }
});

it("loads the Settings configuration count through the authenticated summary endpoint", async () => {
  api.mockResolvedValue({
    success: true,
    data: { configured_campaigns: 2, workflow_status: "unverified" },
  });
  await expect(getLinkedHelperConnectionSummary()).resolves.toEqual({
    configured_campaigns: 2,
    workflow_status: "unverified",
  });
  expect(api).toHaveBeenCalledWith("/campaigns/linkedin-status", "GET");
});

it("loads per-lead Linked Helper statuses and skips empty queries", async () => {
  await expect(getLinkedHelperLeadStatuses("campaign", [])).resolves.toEqual({
    statuses: {},
  });
  expect(api).not.toHaveBeenCalled();
  api.mockResolvedValue({
    success: true,
    data: {
      statuses: {
        "lead-1": {
          status: "accepted",
          http_status: 200,
          enrolled_in_other_campaign: false,
        },
      },
    },
  });
  const res = await getLinkedHelperLeadStatuses("campaign", [
    "lead-1",
    "lead-2",
  ]);
  expect(api).toHaveBeenCalledWith(
    "/campaigns/campaign/linkedin/lead-statuses",
    "GET",
    undefined,
    { campaign_lead_ids: "lead-1,lead-2" },
  );
  expect(res.statuses["lead-1"].status).toBe("accepted");
});
it("derives the LinkedIn message from the email body without its subject line", () => {
  expect(linkedInMessageFromMail("Subject: Hi\n\nHello Jane,\nBody.")).toBe(
    "Hello Jane,\nBody.",
  );
  expect(linkedInMessageFromMail("Just a body")).toBe("Just a body");
  expect(linkedInMessageFromMail("Subject: only")).toBe("");
  expect(linkedInMessageFromMail(null)).toBe("");
  expect(
    linkedInMessageFromMail(`Subject: x\n\n${"a".repeat(9000)}`),
  ).toHaveLength(8000);
});
