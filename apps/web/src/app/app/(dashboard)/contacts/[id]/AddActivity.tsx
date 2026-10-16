"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const TYPES = ["NOTE", "CALL", "EMAIL", "SMS", "MEETING"];

export default function AddActivity({
  addNote,
}: {
  addNote: (type: string, body: string) => Promise<boolean>;
}) {
  const router = useRouter();
  const [type, setType] = useState("NOTE");
  const [body, setBody] = useState("");
  const [pending, start] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  function submit() {
    if (!body.trim()) {
      inputRef.current?.focus();
      return;
    }
    start(async () => {
      const ok = await addNote(type, body.trim());
      if (ok) {
        setBody("");
        toast.success("Activity logged");
        router.refresh();
      } else {
        toast.error("Could not log activity.");
      }
    });
  }

  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <Select value={type} onValueChange={(v) => v && setType(String(v))}>
        <SelectTrigger className="w-full sm:w-32">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {TYPES.map((t) => (
            <SelectItem key={t} value={t}>
              {t}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Input
        ref={inputRef}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            submit();
          }
        }}
        placeholder="Add a note, call summary, email recap…"
        className="flex-1"
      />
      <Button type="button" onClick={submit} disabled={pending}>
        <Send className="h-4 w-4" />
        Add
      </Button>
    </div>
  );
}
