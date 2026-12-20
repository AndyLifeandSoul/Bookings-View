/** The messages in a support conversation, HQ's on one side and the venue's on the other. */
export function Conversation({
  messages,
  mine,
}: {
  messages: { id: string; fromHq: boolean; authorName: string; body: string; imageType: string | null; createdAt: Date }[];
  /** Which side is "me": the venue's messages, or HQ's. */
  mine: "venue" | "hq";
}) {
  const time = (d: Date) => d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
  return (
    <ol className="flex flex-col gap-3">
      {messages.map((m) => {
        const own = (mine === "hq") === m.fromHq;
        return (
          <li key={m.id} className={`flex flex-col ${own ? "items-end" : "items-start"}`}>
            <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${own ? "bg-[var(--accent)] text-white" : "border border-zinc-200 bg-white text-zinc-800"}`}>
              <p className="whitespace-pre-wrap">{m.body}</p>
              {m.imageType && (
                <a href={`/api/support-image/${m.id}`} target="_blank" rel="noreferrer" className="mt-2 block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/support-image/${m.id}`} alt="Screenshot" className="max-h-64 rounded-lg border border-black/10" />
                </a>
              )}
            </div>
            <span className="mt-1 px-1 text-xs text-zinc-400">
              {m.fromHq ? `${m.authorName}, Book Me In` : m.authorName} · {time(m.createdAt)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
