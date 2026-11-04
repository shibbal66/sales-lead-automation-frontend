import { getBillingSubscription } from "@/services/billing/billingServices";
import { useBillingStore } from "@/store/billing/billingStore";
import { getSessionGeneration } from "@/lib/sessionStores";

export const BILLING_SETTINGS_PATH = "/settings?tab=billing";

export async function refreshBillingAfterStripeReturn(
  signal?: AbortSignal,
): Promise<boolean> {
  const generation = getSessionGeneration();
  for (let attempt = 0; attempt < 5; attempt++) {
    if (signal?.aborted || generation !== getSessionGeneration()) return false;
    const response = await getBillingSubscription();
    if (signal?.aborted || generation !== getSessionGeneration()) return false;
    const subscription = response.data?.subscription;
    if (
      response.success &&
      subscription?.stripeSubscriptionId &&
      ["active", "trialing"].includes(subscription.status)
    ) {
      useBillingStore.getState().setSubscription(subscription);
      await useBillingStore.getState().fetchBillingQuota();
      return true;
    }
    if (attempt < 4)
      await new Promise<void>((resolve) => {
        const done = () => {
          clearTimeout(timer);
          signal?.removeEventListener("abort", done);
          resolve();
        };
        const timer = setTimeout(done, 2000);
        signal?.addEventListener("abort", done, { once: true });
      });
  }
  return false;
}
