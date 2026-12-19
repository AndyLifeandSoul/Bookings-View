/**
 * Which emails a guest has had, for the tracker on the booking. New emails
 * are tagged with a kind when they're sent (Message.kind, set by
 * logOutboundEmail in both apps). Older ones, from before the tag existed,
 * are worked out from their subject; a venue's own custom subject that
 * doesn't match falls back to "Email".
 */
export type EmailKind =
  | "confirmation"
  | "enquiry_received"
  | "moved_confirmation"
  | "reminder"
  | "thank_you"
  | "cancellation"
  | "enquiry_declined"
  | "change"
  | "payment"
  | "proposal"
  | "pre_order"
  | "reply"
  | "other";

export const EMAIL_KIND_LABEL: Record<EmailKind, string> = {
  confirmation: "Confirmation",
  enquiry_received: "Enquiry received",
  moved_confirmation: "New system confirmation",
  reminder: "Reminder",
  thank_you: "Thank you",
  cancellation: "Cancellation",
  enquiry_declined: "Enquiry declined",
  change: "Booking updated",
  payment: "Payment",
  proposal: "Proposal",
  pre_order: "Food choices",
  reply: "Reply from staff",
  other: "Email",
};

const KNOWN = new Set<string>(Object.keys(EMAIL_KIND_LABEL));

export function emailKind(m: { kind?: string | null; subject?: string | null }): EmailKind {
  if (m.kind && KNOWN.has(m.kind)) return m.kind as EmailKind;
  const s = (m.subject ?? "").toLowerCase();
  if (/^re:/.test(s)) return "reply";
  if (/reminder/.test(s)) return "reminder";
  if (/is cancelled|been cancelled/.test(s)) return "cancellation";
  if (/is updated/.test(s)) return "change";
  if (/received your enquiry|your enquiry at/.test(s)) return "enquiry_received";
  if (/thanks for visiting/.test(s)) return "thank_you";
  if (/payment (needed|requested)/.test(s)) return "payment";
  if (/proposal/.test(s)) return "proposal";
  if (/food choices|pre-?order/.test(s)) return "pre_order";
  if (/booking at .* is confirmed \(dmn-/.test(s)) return "moved_confirmation";
  if (/is confirmed|you're booked in|booking is confirmed/.test(s)) return "confirmation";
  return "other";
}
