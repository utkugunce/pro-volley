import { LegacyProRoute } from "@/components/LegacyProRoute";

export const metadata = { title: "Pro Volley", robots: { index: false, follow: false } };
export default function Page() {
  return <LegacyProRoute view="workbench" />;
}
