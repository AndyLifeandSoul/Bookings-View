import { NextRequest, NextResponse } from "next/server";
import { getCurrentStaffSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db/client";
import { chatIsOpen, currentChat, sendChatMessage } from "@/lib/support/chat";

/** The chat bubble's data: whether chat is open, and this login's current chat. Reading it marks HQ's replies as seen. */
export async function GET() {
  const session = await getCurrentStaffSession();
  if (!session) return NextResponse.json({ error: "Signed out." }, { status: 401 });
  const [open, chat] = await Promise.all([chatIsOpen(), currentChat(session)]);
  if (chat && !session.viewingAs) await prisma.supportThread.update({ where: { id: chat.id }, data: { staffReadAt: new Date() } });
  return NextResponse.json({
    open,
    chat: chat && {
      id: chat.id,
      messages: chat.messages.map((m) => ({ id: m.id, fromHq: m.fromHq, author: m.fromHq ? `${m.authorName}, Book Me In` : m.authorName, body: m.body, at: m.createdAt.toISOString() })),
    },
  });
}

export async function POST(request: NextRequest) {
  const session = await getCurrentStaffSession();
  if (!session) return NextResponse.json({ error: "Signed out." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { message?: string; page?: string };
  const res = await sendChatMessage(session, String(body.message ?? ""), body.page ? String(body.page).slice(0, 200) : null);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json({ ok: true });
}
