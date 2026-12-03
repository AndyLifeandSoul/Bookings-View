import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { ForgotForm } from "./forgot-form";

export const dynamic = "force-dynamic";

export default function ForgotPasswordPage() {
  return (
    <div className="relative flex flex-1 flex-col items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-4 text-center">
          <BrandLogo markSize={34} textClassName="text-2xl" />
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900">Forgotten your password?</h1>
        </div>
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-6 [box-shadow:var(--shadow-lg)]">
          <ForgotForm />
        </div>
        <p className="mt-4 text-center text-sm">
          <Link href="/login" className="text-zinc-600 underline underline-offset-2 hover:text-zinc-900">Back to sign in</Link>
        </p>
      </div>
    </div>
  );
}
