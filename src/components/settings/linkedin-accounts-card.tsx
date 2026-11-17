import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Linkedin } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/store/auth/authStore";
import { getLinkedHelperConnectionSummary } from "@/services/campaign/linkedHelperServices";

export function LinkedinAccountsCard() {
  const userId = useAuthStore((state) => state.user?.id);
  return (
    <Card className="p-6 shadow-card">
      <h3 className="flex items-center gap-2 font-display text-lg font-bold">
        <Linkedin className="h-5 w-5" />
        LinkedIn account
      </h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Connect LinkedIn outreach through Linked Helper. Each campaign has its
        own webhook.
      </p>
      {userId && <ConnectionSummary key={userId} />}
      <div className="mt-4 space-y-3 rounded-xl border border-border bg-surface/40 p-4">
        <p className="text-sm">
          Choose a campaign, open LinkedIn outreach, and add the webhook URL
          from your Linked Helper campaign.
        </p>
        <Button asChild className="w-full">
          <Link to="/campaigns">Manage LinkedIn campaigns</Link>
        </Button>
      </div>
    </Card>
  );
}
function ConnectionSummary() {
  const [count, setCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    void getLinkedHelperConnectionSummary()
      .then((result) => {
        if (!cancelled) setCount(result.configured_campaigns);
      })
      .catch(() => {
        if (!cancelled) {
          setCount(null);
          setFailed(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [revision]);
  return (
    <div className="mt-4 space-y-2">
      <p role="status" className="text-sm font-medium">
        {loading
          ? "Checking saved campaign webhooks…"
          : failed
            ? "Webhook status unavailable"
            : count
              ? `${count} campaign ${count === 1 ? "webhook" : "webhooks"} saved`
              : "No campaign webhooks saved"}
      </p>
      <p className="text-xs text-muted-foreground">
        Live Linked Helper workflow status is unverified. A saved webhook does
        not confirm account connectivity or message delivery.
      </p>
      <Button
        variant="outline"
        size="sm"
        disabled={loading}
        onClick={() => setRevision((value) => value + 1)}
      >
        Refresh LinkedIn status
      </Button>
    </div>
  );
}
