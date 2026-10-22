"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Inbox,
  Columns3,
  Users,
  CheckSquare,
  Calculator,
  Workflow,
  CalendarDays,
  Settings,
  BarChart3,
  ScrollText,
  Building2,
  Percent,
  LayoutTemplate,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ITEMS = [
  { label: "Dashboard", href: "/", icon: LayoutDashboard },
  { label: "Leads", href: "/leads", icon: Inbox },
  { label: "Deals", href: "/pipeline", icon: Columns3 },
  { label: "Contacts", href: "/contacts", icon: Users },
  { label: "Tasks", href: "/tasks", icon: CheckSquare },
  { label: "Calendar", href: "/calendar", icon: CalendarDays },
  { label: "Reports", href: "/reports", icon: BarChart3 },
  { label: "Estimator", href: "/qualify", icon: Calculator },
  { label: "Calculators", href: "/tools", icon: Percent },
  { label: "Site builder", href: "/site-builder", icon: LayoutTemplate },
  { label: "Automations", href: "/automations", icon: Workflow },
  { label: "Audit log", href: "/audit", icon: ScrollText },
  { label: "Settings", href: "/settings", icon: Settings },
];

export function SidebarNav({ platform = false }: { platform?: boolean }) {
  const pathname = usePathname();
  const items = platform
    ? [...ITEMS, { label: "Platform", href: "/platform", icon: Building2 }]
    : ITEMS;
  return (
    <nav aria-label="Primary" className="flex flex-col gap-1">
      {items.map(({ label, href, icon: Icon }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-sidebar-primary text-sidebar-primary-foreground"
                : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
            )}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
