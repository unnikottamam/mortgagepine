"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export default function SendEmail({
  contactEmail,
  send,
}: {
  contactEmail: string | null;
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

  return (
    <div className="flex flex-col gap-2">
      <p className="text-muted-foreground text-xs">To: {contactEmail}</p>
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
