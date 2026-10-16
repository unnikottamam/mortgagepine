import "server-only";

// SMS adapter — DEFERRED (no free tier; see PLAN.md §5.1).
// Interface exists so call sites are ready; wiring Twilio is a later, funded step.
// Until then sends are logged, never dropped silently.

export type SmsMessage = { to: string; body: string };

export async function sendSms(msg: SmsMessage): Promise<void> {
  console.info("[sms:deferred] SMS not enabled (see PLAN.md §5.1):", {
    to: msg.to,
    preview: msg.body.slice(0, 40),
  });
}
