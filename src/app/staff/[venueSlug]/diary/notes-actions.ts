"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db/client";
import { getCurrentStaffSession } from "@/lib/auth/session";
import { canUseVenue } from "@/lib/staff/venue-access";
import { actorLabel } from "@/lib/staff/actor";

/**
 * Shift notes on the diary ("Live music tonight 6.30-9pm"). Anyone signed
 * in to the venue can add, change or remove them. On a shared venue login
 * the person's name is asked first, as for booking changes, so the note
 * shows who wrote it.
 */

export interface NoteResult {
  ok: boolean;
  error?: string;
}

const MAX_LENGTH = 500;
const NAME_NEEDED = "Add your name so everyone can see who wrote the note.";

function cleanText(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const text = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").replace(/\r\n?/g, "\n").trim();
  return text ? text.slice(0, MAX_LENGTH) : null;
}

async function signedInFor(venueId: string) {
  const session = await getCurrentStaffSession();
  if (!session || session.needsTwoStep) return { error: "Not signed in." } as const;
  if (session.role === "STAFF" && !(await canUseVenue(session, venueId))) return { error: "That isn't your venue." } as const;
  return { session } as const;
}

export async function addDiaryNote(params: { venueId: string; venueSlug: string; dateStr: string; text: string; actedBy?: string }): Promise<NoteResult> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(params.dateStr)) return { ok: false, error: "That date isn't valid." };
  const text = cleanText(params.text);
  if (!text) return { ok: false, error: "Write the note first." };
  const auth = await signedInFor(params.venueId);
  if ("error" in auth) return { ok: false, error: auth.error };
  const actor = actorLabel(auth.session, params.actedBy);
  if (!actor) return { ok: false, error: NAME_NEEDED };

  await prisma.diaryNote.create({
    data: { venueId: params.venueId, date: new Date(`${params.dateStr}T00:00:00.000Z`), text, createdBy: actor },
  });
  revalidatePath(`/staff/${params.venueSlug}/diary`);
  return { ok: true };
}

export async function updateDiaryNote(params: { venueId: string; venueSlug: string; noteId: string; text: string; actedBy?: string }): Promise<NoteResult> {
  const text = cleanText(params.text);
  if (!text) return { ok: false, error: "A note can't be empty. Remove it instead." };
  const auth = await signedInFor(params.venueId);
  if ("error" in auth) return { ok: false, error: auth.error };
  const actor = actorLabel(auth.session, params.actedBy);
  if (!actor) return { ok: false, error: NAME_NEEDED };

  const { count } = await prisma.diaryNote.updateMany({ where: { id: params.noteId, venueId: params.venueId }, data: { text, updatedBy: actor } });
  if (count === 0) return { ok: false, error: "That note has already been removed." };
  revalidatePath(`/staff/${params.venueSlug}/diary`);
  return { ok: true };
}

export async function deleteDiaryNote(params: { venueId: string; venueSlug: string; noteId: string }): Promise<NoteResult> {
  const auth = await signedInFor(params.venueId);
  if ("error" in auth) return { ok: false, error: auth.error };
  await prisma.diaryNote.deleteMany({ where: { id: params.noteId, venueId: params.venueId } });
  revalidatePath(`/staff/${params.venueSlug}/diary`);
  return { ok: true };
}
