"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { OrgSettings } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

const PROVINCES = [
  ["ON", "Ontario"], ["BC", "British Columbia"], ["AB", "Alberta"], ["QC", "Quebec"],
  ["MB", "Manitoba"], ["SK", "Saskatchewan"], ["NB", "New Brunswick"], ["NS", "Nova Scotia"],
  ["PE", "Prince Edward Island"], ["NL", "Newfoundland & Labrador"], ["YT", "Yukon"],
  ["NT", "Northwest Territories"], ["NU", "Nunavut"],
] as const;

export default function BrokerageForm({
  settings,
  save,
}: {
  settings: OrgSettings;
  save: (data: Partial<OrgSettings>) => Promise<boolean>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [legalName, setLegalName] = useState(settings.legal_name ?? "");
  const [licenseNumber, setLicenseNumber] = useState(settings.license_number ?? "");
  const [province, setProvince] = useState(settings.province ?? "");
  const [allowBranding, setAllowBranding] = useState(settings.allow_agent_branding);
  const [shareData, setShareData] = useState(settings.agent_data_scope === "org");
  const [customDomain, setCustomDomain] = useState(settings.custom_domain ?? "");

  function submit() {
    start(async () => {
      const ok = await save({
        legal_name: legalName.trim() || null,
        license_number: licenseNumber.trim() || null,
        province: province || null,
        allow_agent_branding: allowBranding,
        agent_data_scope: shareData ? "org" : "own",
        custom_domain: customDomain.trim() || null,
      });
      if (ok) {
        toast.success("Brokerage settings saved");
        router.refresh();
      } else toast.error("Could not save — admins only.");
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted-foreground text-sm">
        Your brokerage&apos;s regulatory identity. In Canada, mortgage advertising must disclose
        the authorized brokerage name and licence number — these appear in the footer of every
        email you send.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="bk-legal">Authorized brokerage name</Label>
          <Input
            id="bk-legal"
            placeholder="e.g. Acme Mortgage Inc."
            value={legalName}
            onChange={(e) => setLegalName(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="bk-license">Brokerage licence number</Label>
          <Input
            id="bk-license"
            placeholder="e.g. M12345678"
            value={licenseNumber}
            onChange={(e) => setLicenseNumber(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Province</Label>
          <Select value={province} onValueChange={(v) => v && setProvince(String(v))}>
            <SelectTrigger><SelectValue placeholder="Select province" /></SelectTrigger>
            <SelectContent>
              {PROVINCES.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex flex-col gap-2 border-t pt-4">
        <h3 className="text-sm font-semibold">Agent branding policy</h3>
        <label className="flex items-start gap-2 text-sm">
          <Checkbox
            checked={allowBranding}
            onCheckedChange={(c) => setAllowBranding(c === true)}
            className="mt-0.5"
          />
          <span>
            Allow agents to set their own website, social links and email signature.
            <span className="text-muted-foreground block text-xs">
              When off, only admins can edit the brokerage&apos;s website, social links and
              signature — agents use the brokerage branding.
            </span>
          </span>
        </label>
      </div>

      <div className="flex flex-col gap-1.5 border-t pt-4">
        <Label htmlFor="bk-domain">Custom domain</Label>
        <Input
          id="bk-domain"
          placeholder="acmemortgage.ca"
          value={customDomain}
          onChange={(e) => setCustomDomain(e.target.value)}
        />
        <span className="text-muted-foreground text-xs">
          Serve your public site from your own domain. After saving, point the domain&apos;s DNS to
          MortgagePine (see the deploy guide) — we provision the TLS certificate automatically.
        </span>
      </div>

      <div className="flex flex-col gap-2 border-t pt-4">
        <h3 className="text-sm font-semibold">Client data visibility</h3>
        <label className="flex items-start gap-2 text-sm">
          <Checkbox
            checked={shareData}
            onCheckedChange={(c) => setShareData(c === true)}
            className="mt-0.5"
          />
          <span>
            Let agents see the whole brokerage&apos;s leads, clients and deals.
            <span className="text-muted-foreground block text-xs">
              When off (default), each agent sees only the leads and clients they own; turn it on
              to run a shared book. Owners and admins always see everything either way — Canadian
              brokerages are required to supervise all agents&apos; files.
            </span>
          </span>
        </label>
      </div>

      <Button type="button" className="w-fit" onClick={submit} disabled={pending}>
        Save brokerage settings
      </Button>
    </div>
  );
}
