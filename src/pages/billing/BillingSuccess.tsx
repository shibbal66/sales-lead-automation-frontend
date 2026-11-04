import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import {
  BILLING_SETTINGS_PATH,
  refreshBillingAfterStripeReturn,
} from "@/lib/billingReturn";

export default function BillingSuccess() {
  const [status, setStatus] = useState<
    "checking" | "confirmed" | "pending" | "error"
  >("checking");
  useEffect(() => {
    const controller = new AbortController();
    void refreshBillingAfterStripeReturn(controller.signal)
      .then((confirmed) => {
        if (!controller.signal.aborted)
          setStatus(confirmed ? "confirmed" : "pending");
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("error");
      });
    return () => controller.abort();
  }, []);
  return (
    <Card
      className="mx-auto max-w-md p-8 text-center shadow-card"
      role="status"
    >
      {status === "checking" && (
        <Loader2
          className="mx-auto h-8 w-8 animate-spin text-primary"
          aria-hidden
        />
      )}
      <h1 className="mt-4 font-display text-lg font-bold">
        {status === "confirmed"
          ? "Subscription active"
          : status === "checking"
            ? "Confirming your subscription"
            : "Subscription confirmation pending"}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {status === "confirmed"
          ? "Your billing account reports an active subscription."
          : status === "error"
            ? "We could not check your subscription. Please check billing settings before trying another payment."
            : "Payment processing may take a moment. This page does not confirm payment until your subscription is active."}
      </p>
      {status !== "checking" && (
        <Link
          className="mt-4 inline-block text-primary underline"
          to={BILLING_SETTINGS_PATH}
        >
          View billing settings
        </Link>
      )}
    </Card>
  );
}
