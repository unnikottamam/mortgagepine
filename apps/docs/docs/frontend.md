---
title: Frontend (apps/web)
sidebar_position: 2
---

# Frontend — `apps/web`

Next.js 16 (App Router) + React 19 + TypeScript + Tailwind 4. A **pure
frontend / BFF**: it holds no business logic and reads everything from the API.

## Layout

```
apps/web/src/
├── proxy.ts             hostname → surface routing (marketing/app/tenant)
├── app/
│   ├── page.tsx         marketing home
│   ├── app/
│   │   ├── login/       sign-in
│   │   ├── (dashboard)/ auth-gated CRM — layout validates the cookie
│   │   │   ├── page.tsx         dashboard
│   │   │   ├── leads/           leads inbox
│   │   │   ├── pipeline/        deal board
│   │   │   ├── contacts/[id]/   contact detail (docs, meetings, sequences, …)
│   │   │   ├── calendar/        agenda + month grid
│   │   │   ├── automations/     templates + sequences builder
│   │   │   ├── qualify/         affordability estimator
│   │   │   ├── reports/         analytics
│   │   │   ├── audit/           audit log (admin only)
│   │   │   └── settings/        org/calendar/webhook settings
│   │   └── api/documents/[id]/  download proxy (keeps JWT server-side)
│   └── sites/[domain]/  tenant public site (estimator, contact, booking)
├── components/          shadcn/ui + app components (sidebar-nav, phone-input, …)
└── lib/                 api, session, config, tenant, datetime, format, utils
```

## Data access — `lib/api.ts`

A single typed client. `apiGet/apiPost/apiPatch/apiDelete` wrap `fetch` against
`API_URL`, attach the bearer token from the cookie (`authHeader()`) when
`{ auth: true }`, and `cache: "no-store"`. Types mirror the FastAPI Pydantic
schemas. All components import from here — never `fetch` the API directly.

## Auth & session — `lib/session.ts`

`getCurrentUser()` reads the `mg_token` cookie and validates it via
`GET /v1/auth/me`, returning `{ id, email, name, role, organizationId }` or
`null`. `requireRole(min)` gates by role rank (`AGENT < ADMIN < OWNER`). The
`(dashboard)` layout redirects unauthenticated users to `/app/login`.

## Mutations — Server Actions

Pages declare `"use server"` action functions that call the API client and then
`revalidatePath(...)`. Client components invoke them inside `useTransition` and
surface results with `sonner` toasts. Example pattern:

```tsx
async function save(data): Promise<boolean> {
  "use server";
  const u = await getCurrentUser();
  if (!u) return false;
  const res = await api.updateOrgSettings(u.organizationId, data);
  revalidatePath("/settings");
  return res !== null;
}
```

## UI conventions

- Use **shadcn/ui** components from `src/components/ui`, not hand-rolled markup.
- Base UI composes with the **`render` prop**, not `asChild`
  (e.g. `<Button render={<Link href="…" />}>`).
- Design tokens (incl. the indigo primary) live in `globals.css`; dark mode is
  the `class` strategy via `next-themes`.
- Phone numbers: entered/displayed as `+1 (xxx) xxx-xxxx`, **stored as 10
  digits** (`lib/format.ts`).
- Timezone-aware rendering via `lib/datetime.ts` (`fmtInTz`, `toTzInputValue`,
  `dayKeyInTz`).

## Multi-surface routing — `proxy.ts`

Rewrites by hostname (see [Architecture](./architecture)) and **preserves the
query string**. The excluded matcher skips `/api/`, `/_next/`, and static files —
which is why the document-download route lives at `/api/documents/[id]` (a
same-origin route handler that proxies to the API with the session cookie).

## Build & checks

- While `pnpm dev` runs, use `pnpm typecheck` / `pnpm lint` (a prod `pnpm build`
  concurrently can corrupt `.next`).
- `pnpm build` also regenerates Next's global `PageProps`/`LayoutProps` types.
