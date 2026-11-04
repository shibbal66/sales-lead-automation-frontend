import { useCallback, useEffect, useRef, useState } from "react";
import apiInvoker from "@/lib/apiInvoker";
import { useAuthStore } from "@/store/auth/authStore";
import { useCampaignStore } from "@/store/campaign/campaignStore";
import type { RunCampaignLeadsResponse } from "@/types/campaign";

export type CampaignRunJob = {
  id: string;
  state: string;
  error?: string;
  result?: { sent: number; failed: number; skipped: number };
};
export function describeCampaignRun(job: CampaignRunJob | null) {
  if (!job) return "";
  if (job.state === "completed")
    return `Outreach finished: ${job.result?.sent ?? 0} sent, ${job.result?.failed ?? 0} failed, ${job.result?.skipped ?? 0} skipped.`;
  if (job.state === "failed")
    return (
      job.error || "Outreach stopped. Review the lead errors before retrying."
    );
  if (job.state === "active")
    return "Outreach is running. Progress updates automatically; you can leave this page.";
  if (job.state === "delayed")
    return "Outreach is waiting for its scheduled retry or daily quota reset.";
  return "Outreach is queued. Progress updates automatically.";
}
const terminal = new Set(["completed", "failed", "unknown"]);
export function useCampaignRun(campaignId: string, enabled: boolean) {
  const userId = useAuthStore((state) => state.user?.id);
  const acceptedVersion = useRef(0);
  const [job, setJob] = useState<CampaignRunJob | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const refresh = useCallback(async () => {
    const response = await apiInvoker<{
      success: boolean;
      data?: { job: CampaignRunJob | null };
    }>(`/campaigns/${campaignId}/leads/run`, "GET");
    if (!response.success) throw new Error("Unable to check outreach status.");
    return response.data?.job ?? null;
  }, [campaignId]);
  useEffect(() => {
    if (!enabled || !userId) {
      setJob(null);
      return;
    }
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const check = async () => {
      const version = acceptedVersion.current;
      try {
        const next = await refresh();
        if (cancelled) return;
        if (version !== acceptedVersion.current) {
          timer = setTimeout(check, 1000);
          return;
        }
        setUnavailable(false);
        setJob(next);
        if (next) {
          const store = useCampaignStore.getState();
          await Promise.allSettled([
            store.fetchCampaignById(campaignId),
            store.fetchCampaignLeads(campaignId),
          ]);
        }
      } catch {
        if (!cancelled) setUnavailable(true);
      }
      if (!cancelled) timer = setTimeout(check, 45000);
    };
    void check();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [campaignId, userId, enabled, refresh]);
  const accepted = useCallback((response: RunCampaignLeadsResponse) => {
    if (response.data?.jobId) {
      acceptedVersion.current++;
      setJob({ id: response.data.jobId, state: "waiting" });
    }
  }, []);
  return {
    accepted,
    isRunning: Boolean(job && !terminal.has(job.state)),
    message: unavailable
      ? "Live status is unavailable. Your queued job continues on the server; retrying the status check shortly."
      : describeCampaignRun(job),
  };
}
