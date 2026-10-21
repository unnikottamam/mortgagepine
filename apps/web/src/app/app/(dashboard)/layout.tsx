import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { LogOut, TreePine } from "lucide-react";
import { getCurrentUser } from "@/lib/session";
import { SESSION_COOKIE } from "@/lib/api";
import { SidebarNav } from "@/components/sidebar-nav";
import { MobileNav } from "@/components/mobile-nav";
import { ThemeToggle } from "@/components/theme-toggle";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

// The agent workspace is private — keep it out of search indexes.
export const metadata: Metadata = { robots: { index: false, follow: false } };

async function logout() {
  "use server";
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

function initials(name: string | null, email: string) {
  const base = name ?? email;
  return base
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

export default async function DashboardLayout({ children }: LayoutProps<"/app">) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <div className="flex min-h-full flex-1">
      <aside className="bg-sidebar border-sidebar-border sticky top-0 hidden h-svh w-64 shrink-0 flex-col self-start overflow-y-auto border-r p-4 md:flex">
        <div className="mb-6 flex items-center gap-2 px-2">
          <div className="bg-primary text-primary-foreground flex h-8 w-8 items-center justify-center rounded-lg">
            <TreePine className="h-5 w-5" />
          </div>
          <span className="text-sidebar-foreground font-semibold">MortgagePine</span>
        </div>
        <SidebarNav platform={user.isPlatformAdmin} />
        <div className="text-sidebar-foreground/50 mt-auto px-2 text-xs">
          MortgagePine
        </div>
      </aside>

      <div className="flex flex-1 flex-col">
        <header className="bg-background/80 supports-[backdrop-filter]:bg-background/60 sticky top-0 z-10 flex h-14 items-center justify-between border-b px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-2">
            <MobileNav platform={user.isPlatformAdmin} />
            <span className="text-muted-foreground text-sm">Agent workspace</span>
          </div>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" className="gap-2 px-2" />}>
                <Avatar className="h-7 w-7">
                  <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
                    {initials(user.name, user.email)}
                  </AvatarFallback>
                </Avatar>
                <span className="hidden text-sm sm:inline">{user.name ?? user.email}</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <div className="flex flex-col gap-1 px-2 py-1.5 text-sm">
                  <span className="font-medium">{user.name ?? "Account"}</span>
                  <span className="text-muted-foreground text-xs">{user.email}</span>
                  <Badge variant="secondary" className="mt-1 w-fit">
                    {user.role}
                  </Badge>
                </div>
                <DropdownMenuSeparator />
                <form action={logout}>
                  <button
                    type="submit"
                    className="text-destructive hover:bg-destructive/10 flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign out
                  </button>
                </form>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main className="w-full flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
