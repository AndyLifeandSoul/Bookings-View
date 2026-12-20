import { getCurrentStaffSession } from "@/lib/auth/session";
import { getBusinessType } from "@/lib/business/get-business-type";
import { articlesFor } from "./articles";

/** The guide's articles for whoever is signed in: no table or menu articles for a course or visit business. */
export async function articlesForLogin() {
  const session = await getCurrentStaffSession();
  return articlesFor(session ? await getBusinessType(session.companyId) : "HOSPITALITY");
}
