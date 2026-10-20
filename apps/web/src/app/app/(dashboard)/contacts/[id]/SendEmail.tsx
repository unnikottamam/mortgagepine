"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Send } from "lucide-react";
import type { EmailTemplate } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FieldError } from "@/components/field-error";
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
  const [errors, setErrors] = useState<{ subject?: string; body?: string }>({});

  if (!contactEmail) {
    return (
      <p className="text-muted-foreground text-sm">
        Add an email address to this contact to send them a message.
      </p>
    );
  }

  function onSend() {
    const e: { subject?: string; body?: string } = {};
    if (!subject.trim()) e.subject = "Required.";
    if (!body.trim()) e.body = "Required.";
    setErrors(e);
    if (Object.keys(e).length > 0) return;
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
      setErrors({});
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
      <div className="flex flex-col gap-1.5">
        <Input
          placeholder="Subject"
          value={subject}
          onChange={(e) => {
            setSubject(e.target.value);
            setErrors((x) => ({ ...x, subject: undefined }));
          }}
          aria-invalid={!!errors.subject}
          aria-describedby={errors.subject ? "email-subject-err" : undefined}
        />
        <FieldError id="email-subject-err" message={errors.subject} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Textarea
          rows={4}
          placeholder="Write your message…"
          value={body}
          onChange={(e) => {
            setBody(e.target.value);
            setErrors((x) => ({ ...x, body: undefined }));
          }}
          aria-invalid={!!errors.body}
          aria-describedby={errors.body ? "email-body-err" : undefined}
        />
        <FieldError id="email-body-err" message={errors.body} />
      </div>
      <Button type="button" className="w-fit" onClick={onSend} disabled={pending}>
        <Send className="h-4 w-4" />
        Send email
      </Button>
    </div>
  );
}
