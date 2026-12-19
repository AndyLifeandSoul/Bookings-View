import { CompanySettingsFrame } from "@/components/company-settings-frame";

export const dynamic = "force-dynamic";

export default function CompanySettingsLayout({ children }: { children: React.ReactNode }) {
  return <CompanySettingsFrame crumb="Your business">{children}</CompanySettingsFrame>;
}
