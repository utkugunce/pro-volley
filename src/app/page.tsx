import VolleyboxPage from "./volleybox/page";

export const revalidate = 300;

export function generateMetadata(): import("next").Metadata {
  const title = "TVF → Volleybox Maç Giriş Kokpiti";
  const description =
    "TVF Sultanlar Ligi, Kadınlar 1. Ligi ve Kadınlar 2. Ligi maçlarını Volleybox'a hızlı giriş, Excel (.xlsx) dışa aktarım ve eşleştirme kokpiti.";

  return {
    title: {
      absolute: title,
    },
    description,
    robots: { index: false, follow: false },
    openGraph: {
      title,
      description,
      type: "website",
      locale: "tr_TR",
      images: [{ url: "/opengraph-image", width: 1200, height: 630, type: "image/png", alt: "Volleybox Maç Giriş Kokpiti" }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/opengraph-image"],
    },
  };
}

export default function Page() {
  return <VolleyboxPage />;
}
