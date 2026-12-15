import { AxiosError } from "axios";
import { useEffect, useRef, useState } from "react";
import { Linkedin, RefreshCw } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuthStore } from "@/store/auth/authStore";
import { getApiErrorMessage } from "@/lib/apiToast";
import { formatDateTime } from "@/lib/dateFormatting";
import { getCampaignLeads } from "@/services/campaign/campaignServices";
import type { CampaignLeadApiModel } from "@/types";
import {
  getLinkedHelperConfiguration,
  saveLinkedHelperConfiguration,
  enrollLinkedHelperLeads,
  getLinkedHelperEnrollments,
  getLinkedHelperLeadStatuses,
  validateLinkedHelperWebhook,
  enrollmentLabels,
  linkedInMessageFromMail,
  type LinkedHelperConfiguration,
  type LinkedHelperEnrollment,
  type LinkedHelperLeadStatus,
  type EnrollmentResult,
} from "@/services/campaign/linkedHelperServices";

// Remount on campaign/account changes so credentials and drafts never cross accounts.
export function LinkedHelperPanel({ campaignId }: { campaignId: string }) {
  const userId = useAuthStore((state) => state.user?.id);
  const [open, setOpen] = useState(false);
  return (
    <Card className="p-5 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-display text-base font-bold">
            <Linkedin className="h-4 w-4" /> LinkedIn outreach
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Enroll assigned leads in your Linked Helper campaign.
          </p>
        </div>
        <Button
          variant="outline"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? "Close Linked Helper" : "Open Linked Helper"}
        </Button>
      </div>
      {open && userId && (
        <LinkedHelperContent
          key={`${userId}:${campaignId}`}
          campaignId={campaignId}
        />
      )}
    </Card>
  );
}

export function LinkedHelperContent({ campaignId }: { campaignId: string }) {
  const [config, setConfig] = useState<LinkedHelperConfiguration | null>(null);
  const [webhook, setWebhook] = useState("");
  const [leads, setLeads] = useState<CampaignLeadApiModel[]>([]);
  const [leadTotal, setLeadTotal] = useState(0);
  const [leadPage, setLeadPage] = useState(1);
  const [history, setHistory] = useState<LinkedHelperEnrollment[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyPage, setHistoryPage] = useState(1);
  const [leadStatuses, setLeadStatuses] = useState<
    Record<string, LinkedHelperLeadStatus>
  >({});
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [attempted, setAttempted] = useState<Set<string>>(new Set());
  const [results, setResults] = useState<EnrollmentResult[]>([]);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const mounted = useRef(false);
  const mutation = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError("");
    void Promise.all([
      getLinkedHelperConfiguration(campaignId),
      getCampaignLeads(campaignId, { page: leadPage, limit: 10 }),
      getLinkedHelperEnrollments(campaignId, historyPage),
    ])
      .then(async ([configuration, response, enrollments]) => {
        if (cancelled) return;
        if (!response.success || !response.data)
          throw new Error(response.message || "Unable to load assigned leads.");
        const data = response.data;
        const pageLeads = Array.isArray(data) ? data : data.leads;
        const statusResult = pageLeads.length
          ? await getLinkedHelperLeadStatuses(
              campaignId,
              pageLeads.map((row) => row.id),
            )
          : { statuses: {} };
        if (cancelled) return;
        setConfig(configuration);
        setLeads(pageLeads);
        setLeadStatuses(statusResult.statuses || {});
        setLeadTotal(
          response.pagination?.total ??
            (Array.isArray(data)
              ? data.length
              : (data.total ?? data.leads.length)),
        );
        setHistory(enrollments.enrollments);
        setHistoryTotal(enrollments.total);
      })
      .catch((err) => {
        if (!cancelled) {
          setConfig(null);
          setLoadError(getApiErrorMessage(err));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [campaignId, leadPage, historyPage, revision]);

  const refresh = () => setRevision((value) => value + 1);
  const claimed = new Set([
    ...attempted,
    ...history.flatMap((row) =>
      row.campaign_lead_id && row.status !== "rejected"
        ? [row.campaign_lead_id]
        : [],
    ),
    ...Object.entries(leadStatuses).flatMap(([id, info]) =>
      info?.status && info.status !== "rejected" ? [id] : [],
    ),
  ]);
  const rejectedIds = new Set([
    ...history.flatMap((row) =>
      row.campaign_lead_id && row.status === "rejected"
        ? [row.campaign_lead_id]
        : [],
    ),
    ...Object.entries(leadStatuses).flatMap(([id, info]) =>
      info?.status === "rejected" ? [id] : [],
    ),
  ]);
  const chosen = leads.filter(
    (lead) => selected[lead.id] && !claimed.has(lead.id),
  );
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (mutation.current) return;
    const validation = validateLinkedHelperWebhook(webhook.trim());
    if (validation) {
      setError(validation);
      return;
    }
    mutation.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const next = await saveLinkedHelperConfiguration(
        campaignId,
        webhook.trim(),
      );
      if (!mounted.current) return;
      setConfig(next);
      setWebhook("");
      setNotice(
        "Linked Helper webhook saved. Workflow connectivity has not been verified.",
      );
    } catch {
      if (mounted.current)
        setError(
          "Could not save the webhook. Check the URL and backend configuration, then try again.",
        );
    } finally {
      mutation.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  const enroll = async () => {
    if (mutation.current || loading || !config?.configured || !chosen.length)
      return;
    mutation.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    setResults([]);
    const inputs = chosen.map((lead) => {
      const draft = messages[lead.id]?.trim();
      // An unedited draft is left to the backend, which sends the email in its full
      // outgoing format (signature included). Only customized text is sent as written.
      const customized =
        !!draft && draft !== linkedInMessageFromMail(lead.mail_template);
      return {
        campaign_lead_id: lead.id,
        ...(rejectedIds.has(lead.id) ? { retry_rejected: true } : {}),
        ...(customized ? { message: draft } : {}),
      };
    });
    setAttempted(
      (prev) =>
        new Set([...prev, ...inputs.map((lead) => lead.campaign_lead_id)]),
    );
    try {
      const response = await enrollLinkedHelperLeads(campaignId, inputs);
      if (!mounted.current) return;
      setResults(response.results);
      const retryable = new Set(
        response.results
          .filter(
            (result) =>
              result.status === "invalid" ||
              result.status === "missing_message" ||
              result.status === "rejected" ||
              result.status === "rate_limited",
          )
          .map((result) => result.campaign_lead_id),
      );
      setAttempted(
        (prev) => new Set([...prev].filter((id) => !retryable.has(id))),
      );
      setSelected({});
      setNotice(
        "Enrollment request finished. Review each result below. Message delivery is tracked in Linked Helper.",
      );
    } catch (err) {
      if (mounted.current) {
        setSelected({});
        // These backend statuses occur before claims or external requests.
        if (
          err instanceof AxiosError &&
          [400, 404, 409, 422].includes(err.response?.status ?? 0)
        ) {
          setAttempted(
            (prev) =>
              new Set(
                [...prev].filter(
                  (id) =>
                    !inputs.some((input) => input.campaign_lead_id === id),
                ),
              ),
          );
          setError(getApiErrorMessage(err));
          return;
        }
        setError(
          "Enrollment could not be confirmed. Some leads may already be enrolled. Check enrollment history and Linked Helper before trying again.",
        );
      }
    } finally {
      mutation.current = false;
      if (mounted.current) {
        setBusy(false);
        refresh();
      }
    }
  };
  const displayLead = (id: string | null) => {
    const lead = leads.find((row) => row.id === id);
    return (
      lead?.lead_name ||
      lead?.lead_email ||
      (id ? `Lead ${id}` : "Removed lead")
    );
  };
  return (
    <div className="mt-5 space-y-5">
      <p className="text-sm text-muted-foreground">
        Requires Linked Helper Cloud Storage, a started campaign (for
        Multi-campaigns runner), and Stand by mode. Invitations, follow-ups, and
        stopping on replies are managed in Linked Helper within your account’s
        daily limits (recommended max 40 URL-loaded profiles/24h; Standard plan
        caps webhooks at 20 profiles/day). Email outreach settings remain
        separate.
      </p>
      {(error || loadError) && (
        <p
          role="alert"
          className="rounded-md border border-destructive/40 p-3 text-sm text-destructive"
        >
          {error || loadError}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-md border p-3 text-sm">
          {notice}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">
          {loading
            ? "Loading Linked Helper…"
            : config?.configured
              ? "Webhook saved · workflow unverified"
              : config
                ? "Webhook not configured"
                : "Configuration unavailable"}
        </p>
        <Button
          variant="outline"
          size="sm"
          disabled={loading || busy}
          onClick={refresh}
        >
          <RefreshCw className="h-4 w-4" /> Refresh
        </Button>
      </div>
      <form
        className="space-y-2 rounded-lg border p-4"
        onSubmit={(event) => void save(event)}
      >
        <Label htmlFor="linked-helper-webhook">
          {config?.configured
            ? "Replace campaign webhook"
            : "Campaign webhook URL"}
        </Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id="linked-helper-webhook"
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={webhook}
            maxLength={2048}
            placeholder="Paste your Linked Helper webhook URL"
            onChange={(event) => setWebhook(event.target.value)}
            disabled={busy || loading}
          />
          <Button type="submit" disabled={busy || loading || !webhook.trim()}>
            Save webhook
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Create an incoming webhook in the Linked Helper campaign’s Workflow
          tab. Saved URLs are hidden. Set the Linked Helper message template to
          the cs_message custom variable so these messages are sent.
        </p>
      </form>
      <section aria-label="LinkedIn lead enrollment" className="space-y-3">
        <div>
          <h4 className="font-semibold">Choose leads to enroll</h4>
          <p className="text-sm text-muted-foreground">
            Select up to 10 assigned leads on this page. Each needs a LinkedIn
            profile URL. Invalid profiles are skipped individually. Rejected
            enrollments can be selected again after corrections. Each message
            starts from the lead’s email and can be customized before enrolling.
          </p>
        </div>
        {!loading && !leads.length && (
          <p className="text-sm text-muted-foreground">
            No assigned leads. Add leads in the Campaign Leads section below.
          </p>
        )}
        <fieldset
          disabled={busy || loading || !config?.configured}
          className="space-y-2"
        >
          <legend className="sr-only">Assigned leads</legend>
          {leads.map((lead) => (
            <div key={lead.id} className="rounded-lg border p-3">
              <label className="flex cursor-pointer items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 accent-primary"
                  checked={!!selected[lead.id] && !claimed.has(lead.id)}
                  disabled={claimed.has(lead.id)}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setSelected((prev) => ({ ...prev, [lead.id]: checked }));
                    // Start from the lead's email text; an existing draft is kept.
                    if (checked)
                      setMessages((prev) =>
                        prev[lead.id] !== undefined
                          ? prev
                          : {
                              ...prev,
                              [lead.id]: linkedInMessageFromMail(
                                lead.mail_template,
                              ),
                            },
                      );
                  }}
                />
                <span>
                  <span className="font-medium">{displayLead(lead.id)}</span>
                  {lead.lead_company && (
                    <span className="ml-2 text-muted-foreground">
                      {lead.lead_company}
                    </span>
                  )}
                  {claimed.has(lead.id) && (
                    <span className="block text-xs text-muted-foreground">
                      Previously submitted — review history before any retry.
                    </span>
                  )}
                  {!claimed.has(lead.id) && rejectedIds.has(lead.id) && (
                    <span className="block text-xs text-amber-600 dark:text-amber-400">
                      Previously rejected — selecting will explicitly retry.
                    </span>
                  )}
                  {leadStatuses[lead.id]?.enrolled_in_other_campaign && (
                    <span className="block text-xs text-amber-600 dark:text-amber-400">
                      Already enrolled in another campaign — review before
                      enrolling again.
                    </span>
                  )}
                </span>
              </label>
              {selected[lead.id] && !claimed.has(lead.id) && (
                <div className="mt-3 space-y-1">
                  <Label htmlFor={`linkedin-message-${lead.id}`}>
                    Optional message for {displayLead(lead.id)}
                  </Label>
                  <Textarea
                    id={`linkedin-message-${lead.id}`}
                    rows={3}
                    maxLength={8000}
                    value={messages[lead.id] || ""}
                    onChange={(event) =>
                      setMessages((prev) => ({
                        ...prev,
                        [lead.id]: event.target.value,
                      }))
                    }
                    placeholder="Write a personalized LinkedIn message"
                  />
                  <p className="text-xs text-muted-foreground">
                    Starts from this lead’s email text. Left unchanged or blank,
                    the email is sent in its mail format with your signature;
                    edited text is sent exactly as written.
                  </p>
                  <p className="text-right text-xs text-muted-foreground">
                    {messages[lead.id]?.length || 0} / 8000
                  </p>
                </div>
              )}
            </div>
          ))}
        </fieldset>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={busy || loading || leadPage <= 1}
              onClick={() => {
                setSelected({});
                setMessages({});
                setLeadPage((page) => page - 1);
              }}
            >
              Previous leads
            </Button>
            <span className="text-xs">
              Page {leadPage} of {Math.max(1, Math.ceil(leadTotal / 10))}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={busy || loading || leadPage * 10 >= leadTotal}
              onClick={() => {
                setSelected({});
                setMessages({});
                setLeadPage((page) => page + 1);
              }}
            >
              Next leads
            </Button>
          </div>
          <Button
            disabled={busy || loading || !config?.configured || !chosen.length}
            onClick={() => void enroll()}
          >
            {busy
              ? "Working…"
              : `Enroll ${chosen.length} ${chosen.length === 1 ? "lead" : "leads"}`}
          </Button>
        </div>
      </section>
      {!!results.length && (
        <section aria-label="Latest enrollment results" className="space-y-2">
          <h4 className="font-semibold">Latest enrollment results</h4>
          {results.map((result, index) => (
            <p key={`${result.campaign_lead_id}-${index}`} className="text-sm">
              {displayLead(result.campaign_lead_id)}:{" "}
              <strong>{enrollmentLabels[result.status]}</strong>
              {result.message && (
                <span className="block text-muted-foreground">
                  {result.message}
                </span>
              )}
            </p>
          ))}
        </section>
      )}
      <section aria-label="LinkedIn enrollment history" className="space-y-3">
        <h4 className="font-semibold">Enrollment history</h4>
        <p className="text-sm text-muted-foreground">
          “Enrollment accepted” confirms Linked Helper accepted the enrollment
          request. Message delivery is tracked in Linked Helper. For uncertain
          or pending results, check Linked Helper before retrying.
        </p>
        {!loading && !history.length && (
          <p className="text-sm text-muted-foreground">
            No enrollment records yet.
          </p>
        )}
        {!!history.length && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b">
                  <th className="p-2">Lead</th>
                  <th className="p-2">Enrollment status</th>
                  <th className="p-2">Requested</th>
                </tr>
              </thead>
              <tbody>
                {history.map((row) => (
                  <tr className="border-b" key={row.id}>
                    <td className="p-2">{displayLead(row.campaign_lead_id)}</td>
                    <td className="p-2">{enrollmentLabels[row.status]}</td>
                    <td className="whitespace-nowrap p-2">
                      {formatDateTime(row.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={busy || loading || historyPage <= 1}
            onClick={() => setHistoryPage((page) => page - 1)}
          >
            Previous history
          </Button>
          <span className="text-xs">
            Page {historyPage} of {Math.max(1, Math.ceil(historyTotal / 20))}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={busy || loading || historyPage * 20 >= historyTotal}
            onClick={() => setHistoryPage((page) => page + 1)}
          >
            Next history
          </Button>
        </div>
      </section>
    </div>
  );
}
