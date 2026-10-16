import "server-only";

// Email adapter — swappable provider behind one interface (see PLAN.md §5.1).
// Default/free: Resend. With no RESEND_API_KEY, logs to console (dev/free start).

export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
  from?: string;
};

export async function sendEmail(msg: EmailMessage): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  const from = msg.from ?? process.env.EMAIL_FROM ?? "noreply@mgeneral.app";

  if (!key) {
    console.info("[email:dev] (no RESEND_API_KEY) would send:", {
      to: msg.to,
      from,
      subject: msg.subject,
    });
    return;
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from, to: msg.to, subject: msg.subject, html: msg.html }),
  });

  if (!res.ok) {
    throw new Error(`Resend send failed: ${res.status} ${await res.text()}`);
  }
}
