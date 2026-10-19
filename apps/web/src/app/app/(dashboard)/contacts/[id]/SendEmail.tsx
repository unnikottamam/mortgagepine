"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Send } from "lucide-react";
import type { EmailTemplate } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export default function SendEmail({
  contactEmail,
  templates,
  send,
}: {
  contactEmail: string | null;
  templates: EmailTemplate[];
  send: (subject: string, body: string) => Promise<boolean>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");

  if (!contactEmail) {
    return (
      <p className="text-muted-foreground text-sm">
        Add an email address to this contact to send them a message.
      </p>
    );
  }

  function onSend() {
    if (!subject.trim() || !body.trim()) {
      toast.error("Subject and message are required.");
      return;
    }
    start(async () => {
      const ok = await send(subject.trim(), body.trim());
      if (ok) {
        setSubject("");
        setBody("");
        toast.success(`Email sent to ${contactEmail}`);
        router.refresh();
      } else {
        toast.error("Could not send the email.");
      }
    });
  }

  function applyTemplate(id: string) {
    const tpl = templates.find((t) => t.id === id);
    if (tpl) {
      setSubject(tpl.subject);
      setBody(tpl.body);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-muted-foreground text-xs">To: {contactEmail}</p>
        {templates.length > 0 && (
          <Select onValueChange={(v) => v && applyTemplate(String(v))}>
            <SelectTrigger size="sm" className="w-48">
              <SelectValue placeholder="Use a template" />
            </SelectTrigger>
            <SelectContent>
              {templates.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      <Input
        placeholder="Subject"
        value={subject}
        onChange={(e) => setSubject(e.target.value)}
      />
      <Textarea
        rows={4}
        placeholder="Write your message…"
        value={body}
        onChange={(e) => setBody(e.target.value)}
      />
      <Button type="button" className="w-fit" onClick={onSend} disabled={pending}>
        <Send className="h-4 w-4" />
        Send email
      </Button>
    </div>
  );
}
