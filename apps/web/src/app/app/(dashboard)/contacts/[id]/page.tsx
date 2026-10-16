import Link from "next/link";
import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ArrowLeft, Send } from "lucide-react";
import { api } from "@/lib/api";
import { getCurrentUser } from "@/lib/session";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export const dynamic = "force-dynamic";

const money = new Intl.NumberFormat("en-CA", {
  style: "currency",
  currency: "CAD",
  maximumFractionDigits: 0,
});

const ACTIVITY_TYPES = ["NOTE", "CALL", "EMAIL", "SMS", "MEETING"];

function when(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
}

export default async function ContactDetailPage({ params }: PageProps<"/app/contacts/[id]">) {
  const { id } = await params;
  const user = await getCurrentUser();
  const orgId = user?.organizationId ?? "";
  const contact = await api.getContact(orgId, id);
  if (!contact) notFound();

  const name = [contact.first_name, contact.last_name].filter(Boolean).join(" ");
  const init = [contact.first_name?.[0], contact.last_name?.[0]].filter(Boolean).join("").toUpperCase();

  async function addNote(formData: FormData) {
    "use server";
    const u = await getCurrentUser();
    if (!u) return;
    const type = String(formData.get("type") ?? "NOTE");
    const body = String(formData.get("body") ?? "").trim();
    if (!body) return;
    await api.addActivity(u.organizationId, id, type, body);
    revalidatePath(`/contacts/${id}`);
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div>
        <Link
          href="/contacts"
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Contacts
        </Link>
        <div className="mt-2 flex items-center gap-3">
          <Avatar className="h-12 w-12">
            <AvatarFallback className="bg-primary/10 text-primary font-semibold">
              {init}
            </AvatarFallback>
          </Avatar>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{name}</h1>
            <p className="text-muted-foreground text-sm">
              {[contact.email, contact.phone].filter(Boolean).join(" · ") || "No contact info"}
            </p>
          </div>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Deals</CardTitle>
        </CardHeader>
        <CardContent>
          {contact.deals.length === 0 ? (
            <p className="text-muted-foreground text-sm">No deals yet.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {contact.deals.map((d) => (
                <li
                  key={d.id}
                  className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm"
                >
                  <span className="flex items-center gap-2">
                    <Badge variant="secondary">{d.stage}</Badge>
                    <span className="text-muted-foreground">{d.product ?? "—"}</span>
                  </span>
                  <span className="font-medium">
                    {d.loan_amount != null ? money.format(d.loan_amount) : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Log activity</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={addNote} className="flex flex-col gap-2 sm:flex-row">
            <select
              name="type"
              className="border-input bg-transparent dark:bg-input/30 h-9 rounded-md border px-3 text-sm shadow-xs"
            >
              {ACTIVITY_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <Input name="body" required placeholder="Add a note, call summary, email recap…" className="flex-1" />
            <Button type="submit">
              <Send className="h-4 w-4" />
              Add
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Timeline</CardTitle>
        </CardHeader>
        <CardContent>
          {contact.activities.length === 0 ? (
            <p className="text-muted-foreground text-sm">No activity yet. Log the first one above.</p>
          ) : (
            <ol className="border-border flex flex-col gap-5 border-l pl-5">
              {contact.activities.map((a) => (
                <li key={a.id} className="relative">
                  <span className="bg-primary ring-background absolute -left-[26px] top-1 h-2.5 w-2.5 rounded-full ring-4" />
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{a.type}</Badge>
                    <span className="text-muted-foreground text-xs">{when(a.created_at)}</span>
                  </div>
                  <p className="mt-1.5 text-sm whitespace-pre-wrap">{a.body}</p>
                </li>
              ))}
            </ol>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
