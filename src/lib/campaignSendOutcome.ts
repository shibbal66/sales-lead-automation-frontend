import type { SendCampaignLeadEmailsResponse } from "@/types/campaign";

export function getSendOutcome(response: SendCampaignLeadEmailsResponse): {
  sent: boolean;
  message: string;
} {
  const data = response.data;
  if (!response.success || !data)
    return {
      sent: false,
      message: response.message || "Email delivery could not be confirmed.",
    };
  if (data.sent > 0)
    return {
      sent: true,
      message: `${data.sent} email${data.sent === 1 ? "" : "s"} sent.`,
    };
  if (data.dailyLimitReached)
    return {
      sent: false,
      message:
        "Daily email limit reached. No email was sent; try again after midnight UTC.",
    };
  const result = data.results?.[0];
  if (
    result?.fatalCode === "DELIVERY_UNCONFIRMED" ||
    result?.reason === "delivery_unconfirmed"
  ) {
    return {
      sent: false,
      message:
        "Delivery is unconfirmed. Check Gmail before retrying; automatic resending is blocked.",
    };
  }
  return {
    sent: false,
    message:
      result?.error ||
      result?.reason ||
      "Email was skipped. No new delivery was confirmed.",
  };
}
