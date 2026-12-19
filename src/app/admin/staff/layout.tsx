import { CompanySettingsFrame } from "@/components/company-settings-frame";

export const dynamic = "force-dynamic";

/** Team and logins lives in Settings, under Your business. */
export default function TeamLayout({ children }: { children: React.ReactNode }) {
  return <CompanySettingsFrame crumb="Your business">{children}</CompanySettingsFrame>;
}
