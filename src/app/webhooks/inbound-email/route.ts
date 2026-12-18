import { NextRequest } from "next/server";
import { asSystem } from "@/lib/db/company-context";
import { relayReceivedEmail } from "@/lib/email/relay";
import { readSnsNotification } from "@/lib/email/sns-webhook";
/**
 * The email relay. SES receives mail for the reply domain, stores it in S3
 * and tells this webhook through an SNS topic (SES_INBOUND_TOPIC_ARN).
 *
 *   c-<token>@reply.bookmein.now  from the guest: passed to the venue's
 *     inbox, From "<guest> via Book Me In" <v-token@reply.bookmein.now>,
 *     so the venue just replies.
 *   v-<token>@reply.bookmein.now  from the venue: passed to the guest,
 *     From "<venue>" <c-token@reply.bookmein.now>, so the guest just replies.
 *
 * Nothing is passed on when SES marked it as spam or a virus, when it's an
 * automatic reply (out-of-office etc.), more than 30 days after the booking
 * date, to an address we no longer email, or (for v-) when it isn't from
 * the venue. Every message is logged on the booking either way: guests'
 * messages also land in its Messages tab, unread.
 *
 * Answers 200 for anything handled (passed on or deliberately dropped) and
 * 5xx only for a failure worth Amazon retrying (reading S3, sending).
 */
export async function POST(request: NextRequest) {
  const sns = await readSnsNotification(request, process.env.SES_INBOUND_TOPIC_ARN);
  if ("response" in sns) return sns.response;
  return asSystem("inbound-email", () => relayReceivedEmail(sns.message));
}
