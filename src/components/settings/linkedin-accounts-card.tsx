import { Link } from "react-router-dom";
import { Linkedin } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export function LinkedinAccountsCard() {
  return (
    <Card className="p-6 shadow-card">
      <h3 className="flex items-center gap-2 font-display text-lg font-bold"><Linkedin className="h-5 w-5" />LinkedIn account</h3>
      <p className="mt-1 text-sm text-muted-foreground">Connect LinkedIn outreach through Linked Helper. Each campaign has its own connection.</p>
      <div className="mt-4 space-y-3 rounded-xl border border-border bg-surface/40 p-4">
        <p className="text-sm">Choose a campaign, open LinkedIn outreach, and add the webhook URL from your Linked Helper campaign.</p>
        <Button asChild className="w-full"><Link to="/campaigns">Set up LinkedIn in a campaign</Link></Button>
      </div>
    </Card>
  );
}
