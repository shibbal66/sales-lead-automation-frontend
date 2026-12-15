import type { LucideIcon } from "lucide-react";
import { CalendarCheck, Megaphone, MessageSquare, Send, Users } from "lucide-react";
import type { DashboardSummaryData } from "@/types/dashboard";

export type DashboardKpiItem = {
  label: string;
  value: string;
  icon: LucideIcon;
};

/**
 * `totalLeads` comes from the leads list, not the summary payload, so the
 * dashboard reflects leads the user already has even before any campaign exists
 * (H7: the dashboard used to show 0 everywhere while Leads had hundreds).
 */
export function buildDashboardKpis(
  summary: DashboardSummaryData,
  totalLeads?: number
): DashboardKpiItem[] {
  return [
    {
      label: "Total Leads",
      value: (totalLeads ?? 0).toLocaleString(),
      icon: Users
    },
    {
      label: "Total Campaigns",
      value: summary.total_campaigns.toLocaleString(),
      icon: Megaphone
    },
    {
      label: "Emails Sent",
      value: summary.total_emails_sent.toLocaleString(),
      icon: Send
    },
    {
      label: "Reply Rate",
      value: `${summary.reply_rate_percent}%`,
      icon: MessageSquare
    },
    {
      label: "Meetings Booked",
      value: summary.meeting_booking_count.toLocaleString(),
      icon: CalendarCheck
    }
  ];
}

export const DASHBOARD_KPI_COUNT = 5;
