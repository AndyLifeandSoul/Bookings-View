import type { LiveSession } from "@/lib/auth/session";
import { isHqEmail } from "@/lib/hq/is-hq-email";
import { chatIsOpen, currentChat } from "@/lib/support/chat";
import { ChatWidget } from "./chat-widget";

/** The bottom-right chat, for venue logins. Not shown to HQ (it's you) or while HQ views a company. */
export async function ChatLauncher({ session }: { session: LiveSession }) {
  if (session.viewingAs || isHqEmail(session.email)) return null;
  const [open, chat] = await Promise.all([chatIsOpen(), currentChat(session)]);
  return <ChatWidget initiallyOpen={open} hasChat={!!chat} />;
}
