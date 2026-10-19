"use client";

import { useState } from "react";
import { Eye, EyeOff, Copy, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Read-only secret (token/URL) masked by default, with reveal + copy buttons. */
export function SecretField({ value, label }: { value: string; label?: string }) {
  const [show, setShow] = useState(false);
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard may be unavailable (insecure context)
    }
  }

  return (
    <div className="flex gap-2">
      <Input
        readOnly
        type={show ? "text" : "password"}
        value={value}
        aria-label={label}
        className="font-mono text-xs"
        onFocus={(e) => show && e.target.select()}
      />
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label={show ? "Hide" : "Show"}
        aria-pressed={show}
        onClick={() => setShow((s) => !s)}
      >
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </Button>
      <Button type="button" variant="outline" size="icon" aria-label="Copy" onClick={copy}>
        {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
      </Button>
    </div>
  );
}
