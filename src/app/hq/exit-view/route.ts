import { NextRequest, NextResponse } from "next/server";
import { VIEW_AS_COOKIE } from "@/lib/hq/view-as";

/** Leaves "View as owner" and goes back to HQ. A plain link, since changes are refused while viewing. */
export async function GET(request: NextRequest) {
  const res = NextResponse.redirect(new URL("/hq/companies", request.url));
  res.cookies.delete(VIEW_AS_COOKIE);
  return res;
}
