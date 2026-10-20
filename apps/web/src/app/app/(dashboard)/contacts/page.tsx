import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { api } from "@/lib/api";
import { formatPhoneCA } from "@/lib/format";
import { getCurrentUser } from "@/lib/session";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const dynamic = "force-dynamic";

function fullName(c: { first_name: string; last_name: string | null }) {
  return [c.first_name, c.last_name].filter(Boolean).join(" ");
}

function initials(c: { first_name: string; last_name: string | null }) {
  return [c.first_name?.[0], c.last_name?.[0]].filter(Boolean).join("").toUpperCase();
}

export default async function ContactsPage() {
  const user = await getCurrentUser();
  const contacts = await api.getContacts(user?.organizationId ?? "");

  return (
    <div className="flex max-w-7xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Contacts</h1>
        <p className="text-muted-foreground text-sm">{contacts.length} contacts.</p>
      </div>

      {contacts.length === 0 ? (
        <Card className="text-muted-foreground border-dashed p-10 text-center text-sm">
          No contacts yet. Convert a lead from the Leads inbox to create one.
        </Card>
      ) : (
        <Card className="overflow-hidden p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {contacts.map((c) => (
                <TableRow key={c.id} className="group">
                  <TableCell>
                    <Link href={`/contacts/${c.id}`} className="flex items-center gap-3">
                      <Avatar className="h-8 w-8">
                        <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
                          {initials(c)}
                        </AvatarFallback>
                      </Avatar>
                      <span className="font-medium group-hover:text-primary">{fullName(c)}</span>
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{c.email ?? "—"}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {c.phone ? formatPhoneCA(c.phone) : "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <Link
                      href={`/contacts/${c.id}`}
                      className="text-muted-foreground hover:text-primary inline-flex"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
