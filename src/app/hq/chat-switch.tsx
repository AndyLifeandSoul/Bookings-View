import { setChatOnline } from "./actions";

/** You're online for chat, or not. Chat only opens to venues inside the support hours as well. */
export function ChatSwitch({ online }: { online: boolean }) {
  return (
    <form action={setChatOnline} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="online" value={online ? "off" : "on"} />
      <span className="flex items-center gap-2 text-sm font-medium text-zinc-800">
        <span className={`h-2.5 w-2.5 rounded-full ${online ? "bg-emerald-500" : "bg-zinc-300"}`} />
        {online ? "You're online for chat" : "You're offline for chat"}
      </span>
      <button type="submit" className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-800 hover:bg-zinc-50">
        {online ? "Go offline" : "Go online"}
      </button>
    </form>
  );
}
