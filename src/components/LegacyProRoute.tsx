"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export function LegacyProRoute({ view = "workbench" }: { view?: "workbench" | "matches" | "fixture" }) {
  const router = useRouter();
  const href = "/?gorunum=" + view;
  useEffect(() => { router.replace(href); }, [router, href]);
  return <main className="p-6"><Link href={href}>Volleybox Maç Giriş Kokpitini Aç</Link></main>;
}
