const securityHeaders = [
  {
    key: "X-DNS-Prefetch-Control",
    value: "on",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    key: "X-Frame-Options",
    value: "DENY",
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "img-src 'self' https://*.volleybox.net data: blob:",
      `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV !== "production" ? " 'unsafe-eval'" : ""} https://va.vercel-scripts.com https://www.googletagmanager.com`,
      "style-src 'self' 'unsafe-inline'",
      "connect-src 'self' https://*.vercel-storage.com https://va.vercel-scripts.com https://vitals.vercel-insights.com https://*.supabase.co wss://*.supabase.co https://www.google-analytics.com https://*.google-analytics.com https://analytics.google.com",
      "font-src 'self' data:",
      "manifest-src 'self'",
      "worker-src 'self'",
      "frame-ancestors 'none'",
    ].join("; "),
  },
];

const isGitHubPages = process.env.GITHUB_PAGES === "1";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // GitHub Pages statik yayın için: GITHUB_PAGES=1 ile derlenince ./out üretilir.
  ...(isGitHubPages
    ? {
        output: "export",
        basePath: "/pro-volley",
        trailingSlash: true,
      }
    : process.env.STANDALONE_BUILD === "1"
      ? { output: "standalone" }
      : {}),
  // Vercel Deployment Storage (Hobby 10 GB): data/ her fonksiyona kopyalandığı için her deploy
  // fonksiyon sayısı × ~8,5 MB yer kaplıyordu. Artık yalnızca çalışma anında fs ile okunan dosyalar,
  // yalnızca ihtiyaç duyan rotalara eklenir:
  // - data/raw (yalnızca scraper girdisi) hiçbir fonksiyona girmez.
  // - data/team-rosters.json (~3,7 MB) yalnızca takım sayfalarına (/takim) girer.
  // - data/volleybox-mappings.json `import` ile paketlenir; fs ile okunmaz.
  outputFileTracingIncludes: {
    "/**/*": [
      "./data/cities.json",
      "./data/fixtures.json",
      "./data/sultanlar_ligi.json",
      "./data/kadinlar_1_lig.json",
      "./data/kadinlar_2_lig.json",
      "./data/manual-overrides.json",
      "./data/cities/**/*",
    ],
    "/takim/**/*": ["./data/team-rosters.json"],
  },
  outputFileTracingExcludes: {
    "/**/*": ["./data/raw/**/*"],
    // team-rosters.json, teamData barrel'ını import eden her rotaya otomatik izleniyordu; çalışma
    // anında yalnızca getTeamDetailsBySlug (/takim) okur.
    "/api/club/teams": ["./data/team-rosters.json"],
    "/api/health": ["./data/team-rosters.json"],
    "/istatistikler": ["./data/team-rosters.json"],
    "/istatistikler/**/*": ["./data/team-rosters.json"],
    "/karsilastir": ["./data/team-rosters.json"],
    "/kulupler": ["./data/team-rosters.json"],
    "/kulupler/**/*": ["./data/team-rosters.json"],
    "/sitemap.xml": ["./data/team-rosters.json"],
  },
  typescript: {
    // CI ve yerel ortamda 'npm run typecheck' calistirildigi icin Vercel build suresini 35+ saniye kisaltmak amaciyla derleme sirasinda tsc atlanir
    ignoreBuildErrors: true,
  },
  experimental: {
    // Lucide ikonlarının tüm paketi yerine yalnızca kullanılan ikonların import edilmesini sağlayarak derleme süresini ve bundle boyutunu düşürür
    optimizePackageImports: ["lucide-react", "motion"],
    agentUpgrade: "security",
  },
  images: {
    // Vercel Image Optimization kota asimlarini ve fatura sisirme saldirilarini onlemek icin gorseller dogrudan CDN uzerinden sunulur
    unoptimized: true,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**.volleybox.net",
      },
      {
        protocol: "https",
        hostname: "**.dsg-images.com",
      },
    ],
  },
  ...(isGitHubPages
    ? {}
    : {
        async redirects() {
          // Eski `?city=<il>` adresleri (ör. /fikstur?city=istanbul) yol tabanlı sayfalara (/fikstur/istanbul) yönlenir.
          // Yalnızca ASCII slug değerleri yönlenir; diğer değerler (ör. `Tüm İller`, `all`) eskisi gibi tüm illeri gösteren ana sayfada kalır.
          // Ana sekme sayfaları artık searchParams okumadığı için statik/ISR olarak CDN'den servis edilir.
          const cityQuery = [{ type: "query", key: "city", value: "^(?<city>(?!all$)[A-Za-z0-9_-]+)$" }];
          return [
            { source: "/", has: cityQuery, destination: "/:city", permanent: false },
            ...["fikstur", "puan-durumu", "sonuclar", "gunun-maclari", "grup-durumu"].map((tab) => ({
              source: `/${tab}`,
              has: cityQuery,
              destination: `/${tab}/:city`,
              permanent: false,
            })),
          ];
        },
        async rewrites() {
          // Eski `/takim/<slug>?sehir=<il>` ve `?city=<il>` adresleri çalışmaya devam eder (URL değişmez);
          // içerik, arama parametresi okumayan statik/ISR `/takim/<slug>/<il>` rotasından gelir.
          return {
            beforeFiles: ["sehir", "city"].map((key) => ({
              source: "/takim/:slug",
              has: [{ type: "query", key, value: "(?<cityParam>[^/]+)" }],
              destination: "/takim/:slug/:cityParam",
            })),
          };
        },
        async headers() {
          return [
            {
              source: "/sw.js",
              headers: [
                {
                  key: "Cache-Control",
                  value: "no-cache, no-store, must-revalidate",
                },
                {
                  key: "Content-Type",
                  value: "application/javascript; charset=utf-8",
                },
              ],
            },
            {
              source: "/:path*",
              headers: securityHeaders,
            },
          ];
        },
      }),
};

export default nextConfig;
