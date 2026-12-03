// Starts Next.js listening on IPv6 and IPv4 (host "::") when the machine
// supports IPv6, so Railway's private network (*.railway.internal) can
// reach it as well as the public domain (audit D11). Falls back to the
// normal IPv4-only start where IPv6 isn't available, so this can never stop
// the app from starting.
import net from "node:net";
import { spawn } from "node:child_process";

function ipv6Works() {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.once("error", () => resolve(false));
    probe.listen(0, "::", () => probe.close(() => resolve(true)));
  });
}

const args = ["next", "start", ...process.argv.slice(2)];
if (await ipv6Works()) args.push("-H", "::");
console.log(`[start] npx ${args.join(" ")}`);
const child = spawn("npx", args, { stdio: "inherit", env: process.env });
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => child.kill(sig));
child.on("exit", (code, signal) => process.exit(signal ? 1 : (code ?? 0)));
