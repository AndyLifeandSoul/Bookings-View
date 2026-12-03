import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { findValidReset } from "@/lib/auth/password-reset";
import { ResetForm } from "./reset-form";

export const dynamic = "force-dynamic";

export default async function ResetPasswordPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const valid = await findValidReset(token);
  return (
    <div className="relative flex flex-1 flex-col items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-4 text-center">
          <BrandLogo markSize={34} textClassName="text-2xl" />
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900">Choose a new password</h1>
        </div>
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-6 [box-shadow:var(--shadow-lg)]">
          {valid ? (
            <ResetForm token={token} />
          ) : (
            <div className="text-sm text-zinc-600">
              <p className="font-medium text-zinc-900">This link has run out</p>
              <p className="mt-2">Links work once and last an hour.</p>
              <Link href="/forgot-password" className="mt-4 inline-block text-zinc-900 underline underline-offset-2">Ask for a new link</Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
