import { NextResponse } from "next/server";
import { isSnsUrl, verifySnsMessage, type SnsMessage } from "./sns";

/**
 * The checks every Amazon SNS webhook does before trusting a word of the
 * request: it parses, it's from the expected topic, Amazon's signature is
 * good. A subscription confirmation is answered here (only once all that
 * has passed), so the topic can be pointed at the webhook. Returns either
 * the response to send straight back, or the notification's message text.
 */
export async function readSnsNotification(
  request: Request,
  topicArn: string | undefined,
): Promise<{ response: NextResponse } | { message: string; snsMessageId: string }> {
  if (!topicArn) return { response: NextResponse.json({ error: "Not set up." }, { status: 503 }) };

  let sns: SnsMessage;
  try {
    sns = JSON.parse(await request.text());
  } catch {
    return { response: NextResponse.json({ error: "Bad request." }, { status: 400 }) };
  }
  if (!sns || sns.TopicArn !== topicArn || !(await verifySnsMessage(sns))) {
    return { response: NextResponse.json({ error: "Not from our topic." }, { status: 403 }) };
  }

  if (sns.Type === "SubscriptionConfirmation") {
    if (isSnsUrl(sns.SubscribeURL)) {
      const res = await fetch(sns.SubscribeURL!);
      if (!res.ok) return { response: NextResponse.json({ error: "Couldn't confirm." }, { status: 502 }) };
    }
    return { response: NextResponse.json({ ok: true, confirmed: true }) };
  }
  if (sns.Type !== "Notification") return { response: NextResponse.json({ ok: true }) };
  return { message: sns.Message, snsMessageId: sns.MessageId };
}
