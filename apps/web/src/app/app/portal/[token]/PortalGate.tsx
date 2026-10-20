"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { TreePine, MailCheck, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function PortalGate({
  orgName,
  emailMasked,
  hasEmail,
  expired,
  requestLink,
}: {
  orgName: string;
  emailMasked: string | null;
  hasEmail: boolean;
  expired: boolean;
  requestLink: () => Promise<boolean>;
}) {
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();

  function send() {
    start(async () => {
      const ok = await requestLink();
      if (ok) setSent(true);
      else toast.error("Could not send the link. Please try again.");
    });
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-16">
      <div className="flex flex-col items-center gap-2 text-center">
        <span className="text-primary flex items-center gap-1.5 text-sm font-semibold">
          <TreePine className="h-4 w-4" /> {orgName}
        </span>
        <h1 className="text-2xl font-bold tracking-tight">Your document portal</h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="text-primary h-5 w-5" /> Secure sign-in
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {sent ? (
            <div
              role="status"
              className="flex items-start gap-2 rounded-lg bg-emerald-500/10 px-3 py-3 text-sm text-emerald-700 dark:text-emerald-400"
            >
              <MailCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Check your inbox{emailMasked ? ` (${emailMasked})` : ""} — we sent a secure link.
                It expires in 15 minutes.
              </span>
            </div>
          ) : (
            <>
              {expired && (
                <p role="alert" className="text-destructive text-sm">
                  Your session expired. Request a new secure link to continue.
                </p>
              )}
              <p className="text-muted-foreground text-sm">
                For your security, we&apos;ll email a one-time link to your address on file
                {emailMasked ? ` (${emailMasked})` : ""}. No password needed.
              </p>
              {hasEmail ? (
                <Button type="button" onClick={send} disabled={pending} className="w-full">
                  Email me a secure link
                </Button>
              ) : (
                <p className="text-muted-foreground text-sm">
                  We don&apos;t have an email on file for you. Please contact your broker.
                </p>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
