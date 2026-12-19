/** The staff app's own public address, for links that leave the app and come back (emails, payment returns). */
export function staffAppUrl(): string {
  return (process.env.STAFF_APP_URL || "https://diary.bookmein.now").replace(/\/+$/, "");
}
