import { useCallback, useEffect, useState } from "react";
import { GoogleAuthButton } from "@/components/auth/google-auth-button";
import { Button } from "@/components/ui/button";
import { setPendingGoogleLinkReturn } from "@/utils/googleLinkReturn";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getGoogleLinkStatus } from "@/services/auth/authServices";
import { startGoogleOAuthRedirect } from "@/lib/googleAuth";
import { formatGoogleLinkDetail, parseGoogleLinkStatus } from "@/lib/googleLinkStatus";
import { showApiErrorToast } from "@/lib/apiToast";
import type { UserGoogleLinkData } from "@/types/user";

type GoogleLinkCardProps = {
  /** When provided (e.g. from GET /user), skips the separate status request. */
  linkStatus?: UserGoogleLinkData | null;
  statusLoading?: boolean;
};

function googleLinkHeading(linked: boolean, calendarLinked: boolean): string {
  if (!linked) return "Not linked";
  if (!calendarLinked) return "Calendar not linked";
  return "Linked";
}

function needsGoogleConnect(linked: boolean, calendarLinked: boolean): boolean {
  return !linked || !calendarLinked;
}

export function GoogleLinkCard({ linkStatus, statusLoading }: GoogleLinkCardProps) {
  const [statusError, setStatusError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [linked, setLinked] = useState(linkStatus?.linked ?? false);
  const [calendarLinked, setCalendarLinked] = useState(Boolean(linkStatus?.calendarLinked));
  const [detail, setDetail] = useState("");

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setStatusError(false);
    try {
      const response = await getGoogleLinkStatus();
      if (!response.success || !response.data) throw new Error(response.message || "Could not load Google connection status.");
      const status = parseGoogleLinkStatus(response);
      setLinked(status.linked);
      setCalendarLinked(status.calendarLinked);
      setDetail(formatGoogleLinkDetail(status.linked, status.email, status.name, response.message));
    } catch (error) {
      setStatusError(true);
      setDetail("Could not load Google link status.");
      showApiErrorToast(error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleConnect = () => {
    setConnecting(true);
    setPendingGoogleLinkReturn({ returnTo: "/settings?tab=social" });
    startGoogleOAuthRedirect();
  };

  const isLoading = loading;
  const showConnectButton = !isLoading && !statusError && needsGoogleConnect(linked, calendarLinked);

  return (
    <Card className="p-6 shadow-card">
      <h3 className="font-display text-lg font-bold">Google account &amp; Calendar</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Connect Gmail and Google Calendar for email outreach and meeting sync.
      </p>
      <div className="mt-4 space-y-4 rounded-xl border border-border bg-surface/40 p-4">
        <div className="min-w-0">
          <p className="font-semibold">{isLoading ? "Checking connection…" : statusError ? "Connection status unavailable" : googleLinkHeading(linked, calendarLinked)}</p>
          <p className="text-xs text-muted-foreground">
            {isLoading ? <Skeleton className="mt-1 h-3 w-48 max-w-full" /> : detail}
          </p>
        </div>
        {statusError && !isLoading ? <Button variant="outline" onClick={() => void loadStatus()}>Retry status check</Button> : null}
        {!isLoading && !statusError && linked && calendarLinked ? <p className="text-sm text-muted-foreground">Gmail and Google Calendar are connected. No reconnection needed.</p> : null}
        {showConnectButton ? (
          <GoogleAuthButton
            className="w-full"
            loading={connecting}
            onClick={handleConnect}
            label={linked ? "Enable Google Calendar" : "Connect Google"}
          />
        ) : null}
      </div>
    </Card>
  );
}
