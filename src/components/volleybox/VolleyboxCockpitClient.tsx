"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCopy,
  ExternalLink,
  FileSpreadsheet,
  Search,
  AlertTriangle,
  Terminal,
  EyeOff,
  Eye,
  RotateCcw,
  ListChecks,
  PanelRightOpen,
} from "lucide-react";
import type { Match, StandingItem } from "@/types/fixture";
import { VolleyboxWorkbenchPanel } from "@/components/dashboard/VolleyboxWorkbenchPanel";
import { FixtureTable } from "@/components/FixtureTable";
import { MatchInspectorPanel } from "@/components/match/MatchInspectorPanel";
import { downloadVolleyboxExcelFiles, resolveVolleyboxExcelRound } from "@/utils/volleyboxExcel";
import { groupItemsByLeagueAndGroup, type VolleyboxWorkbenchData } from "@/utils/volleyboxWorkbench";

const MobileMatchDrawer = dynamic(
  () => import("@/components/MobileMatchDrawer").then((mod) => mod.MobileMatchDrawer),
  { ssr: false }
);

export type CockpitLeagueKey =
  | "sultanlar"
  | "efeler"
  | "1-lig"
  | "2-lig"
  | "erkekler-1-lig"
  | "erkekler-2-lig";

export interface VolleyboxCockpitMatch {
  id: string;
  leagueKey: CockpitLeagueKey;
  leagueLabel: string;
  grupAdi: string;
  hafta: string;
  tarih: string;
  isoDate: string;
  saat: string;
  salon: string;
  sehir: string;
  takimA: string;
  takimB: string;
  vbNameA: string | null;
  vbNameB: string | null;
  vbUrlA: string | null;
  vbUrlB: string | null;
  setA: string;
  setB: string;
  skor: string;
  setSonuclari: string[];
  isFinished: boolean;
  tournamentUrl: string;
}

export interface UnmappedTeamItem {
  leagueKey: CockpitLeagueKey;
  leagueLabel: string;
  teamName: string;
}

interface VolleyboxCockpitClientProps {
  matches: VolleyboxCockpitMatch[];
  workbenchMatches?: Match[];
  workbenchStandings?: Record<string, StandingItem[]>;
  initialWorkbenchData?: VolleyboxWorkbenchData;
  unmappedTeams: UnmappedTeamItem[];
  updatedAtByLeague: Partial<Record<CockpitLeagueKey, string>>;
  volleyboxUpdatedAtByLeague?: Partial<Record<CockpitLeagueKey, string>>;
  missingFixtures?: {league: string; id: string; title: string; date: string; url: string | null}[];
  tournamentUrlsByLeague?: Partial<Record<CockpitLeagueKey, string>>;
}

const STORAGE_KEY = "pv-vb-entered-v1";

const LEAGUE_FIXTURE_PATHS: Record<string, string> = {
  sultanlar: "/sultanlar-ligi/fikstur",
  "1-lig": "/kadinlar-1-ligi/fikstur",
  "2-lig": "/kadinlar-2-ligi/fikstur",
};

export const VolleyboxCockpitClient: React.FC<VolleyboxCockpitClientProps> = ({
  matches,
  workbenchMatches = [],
  workbenchStandings = {},
  initialWorkbenchData,
  unmappedTeams,
  updatedAtByLeague,
  volleyboxUpdatedAtByLeague = {},
  missingFixtures = [],
  tournamentUrlsByLeague = { sultanlar: "", "1-lig": "", "2-lig": "" },
}) => {
  const [leagueFilter, setLeagueFilter] = useState<"all" | CockpitLeagueKey>("all");
  const [statusFilter, setStatusFilter] = useState<"finished" | "upcoming" | "unmapped" | "all">("finished");
  const [searchQuery, setSearchQuery] = useState("");
  const [hideEntered, setHideEntered] = useState(false);
  const [activeView, setActiveView] = useState<"workbench" | "matches" | "fixture" | "unmapped" | "cli">("workbench");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [enteredIds, setEnteredIds] = useState<Record<string, boolean>>({});
  const [pageSize, setPageSize] = useState(100);
  const [selectedMatch, setSelectedMatch] = useState<Match | null>(null);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        setEnteredIds(JSON.parse(raw));
      }
      const params = new URLSearchParams(window.location.search);
      const lig = params.get("lig");
      if (lig === "sultanlar" || lig === "1-lig" || lig === "2-lig" || lig === "efeler" || lig === "erkekler-1-lig" || lig === "erkekler-2-lig" || lig === "all") {
        setLeagueFilter(lig);
      }
      const view = params.get("gorunum");
      if (
        view === "workbench" ||
        view === "matches" ||
        view === "fixture" ||
        view === "unmapped" ||
        view === "cli"
      ) {
        setActiveView(view);
      }
    } catch {
      // ignore
    }
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const workbenchMatchMap = useMemo(() => {
    const map = new Map<string, Match>();
    for (const m of workbenchMatches) {
      if (m.id) map.set(m.id, m);
    }
    return map;
  }, [workbenchMatches]);

  const handleSelectMatch = (match: Match) => {
    setSelectedMatch(match);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setIsMobileDrawerOpen(true);
    }
  };

  const handleCloseInspector = () => {
    setSelectedMatch(null);
  };

  const handleCloseMobileDrawer = () => {
    setIsMobileDrawerOpen(false);
  };

  const toggleEntered = (id: string) => {
    setEnteredIds((prev) => {
      const next = { ...prev };
      if (next[id]) delete next[id];
      else next[id] = true;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const clearEntered = () => {
    setEnteredIds({});
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedId(key);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(
        () => setCopiedId((curr) => (curr === key ? null : curr)),
        1500
      );
    } catch {
      // ignore
    }
  };

  const stats = useMemo(() => {
    const finished = matches.filter((m) => m.isFinished).length;
    const upcoming = matches.length - finished;
    const missingMapping = matches.filter((m) => !m.vbNameA || !m.vbNameB).length;
    const enteredCount = Object.keys(enteredIds).length;
    return {
      total: matches.length,
      finished,
      upcoming,
      missingMapping,
      enteredCount,
    };
  }, [matches, enteredIds]);

  const filteredMatches = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase("tr");
    return matches
      .filter((m) => {
        if (leagueFilter !== "all" && m.leagueKey !== leagueFilter) return false;
        if (statusFilter === "finished" && !m.isFinished) return false;
        if (statusFilter === "upcoming" && m.isFinished) return false;
        if (statusFilter === "unmapped" && m.vbNameA && m.vbNameB) return false;
        if (hideEntered && enteredIds[m.id]) return false;
        if (q) {
          const hay = [
            m.takimA,
            m.takimB,
            m.vbNameA || "",
            m.vbNameB || "",
            m.grupAdi,
            m.tarih,
            m.salon,
            m.sehir,
          ]
            .join(" ")
            .toLocaleLowerCase("tr");
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (statusFilter === "upcoming") {
          return a.isoDate.localeCompare(b.isoDate) || a.saat.localeCompare(b.saat);
        }
        return b.isoDate.localeCompare(a.isoDate) || b.saat.localeCompare(a.saat);
      });
  }, [matches, leagueFilter, statusFilter, searchQuery, hideEntered, enteredIds]);

  const visibleMatches = useMemo(
    () => filteredMatches.slice(0, pageSize),
    [filteredMatches, pageSize]
  );

  const groupedVisibleMatches = useMemo(
    () =>
      groupItemsByLeagueAndGroup(
        visibleMatches,
        (m) => m.leagueKey,
        (m) => m.leagueLabel,
        (m) => m.grupAdi
      ),
    [visibleMatches]
  );

  const formatMatchCopyLine = (m: VolleyboxCockpitMatch) => {
    const home = m.vbNameA || m.takimA;
    const away = m.vbNameB || m.takimB;
    const scorePart = m.isFinished
      ? `${m.setA}-${m.setB}${m.setSonuclari.length ? ` (${m.setSonuclari.join(", ")})` : ""}`
      : "Oynanmadı";
    return `${m.tarih} ${m.saat} | ${home} - ${away} | ${scorePart}`;
  };

  const leagueMatchesLinks: Array<{ key: CockpitLeagueKey; label: string; url: string }> = (
    [
      { key: "sultanlar", label: "Sultanlar VB Maçlar", url: tournamentUrlsByLeague.sultanlar || "" },
      { key: "efeler", label: "Efeler VB Maçlar", url: tournamentUrlsByLeague.efeler || "" },
      { key: "1-lig", label: "1. Lig VB Maçlar", url: tournamentUrlsByLeague["1-lig"] || "" },
      { key: "2-lig", label: "2. Lig VB Maçlar", url: tournamentUrlsByLeague["2-lig"] || "" },
      { key: "erkekler-1-lig", label: "Erkek 1. Lig VB Maçlar", url: tournamentUrlsByLeague["erkekler-1-lig"] || "" },
      { key: "erkekler-2-lig", label: "Erkek 2. Lig VB Maçlar", url: tournamentUrlsByLeague["erkekler-2-lig"] || "" },
    ] as Array<{ key: CockpitLeagueKey; label: string; url: string }>
  ).filter((item) => Boolean(item.url));

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      <main id="main-content" className="max-w-screen-xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-6 flex-1 space-y-4">
        {/* Sade Tek Satır Başlık, VB Linkleri ve Özet */}
        <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-line/50">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h1 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                TVF → Volleybox Maç Giriş Kokpiti
              </h1>
              <span className="text-[11px] text-ink-3 tabular-nums">
                TVF: Sultanlar {updatedAtByLeague["sultanlar"] || "-"} · Efeler {updatedAtByLeague["efeler"] || "-"} · K. 1. Lig {updatedAtByLeague["1-lig"] || "-"} · K. 2. Lig {updatedAtByLeague["2-lig"] || "-"} · E. 1. Lig {updatedAtByLeague["erkekler-1-lig"] || "-"} · E. 2. Lig {updatedAtByLeague["erkekler-2-lig"] || "-"}
              </span>
            </div>
            <details className="text-xs text-amber-300">
              <summary className="cursor-pointer">Volleybox son kontrol tarihleri · Excel öncesi eşleşmeleri doğrula</summary>
              <p className="mt-1">TVF güncel olsa bile Volleybox verisi eski olabilir. Eşleşme bulunmaması maçın Volleybox’ta kesinlikle olmadığı anlamına gelmez.</p>
              {Object.entries(volleyboxUpdatedAtByLeague).map(([key, date]) => (
                <div key={key}>{key}: {date ? date.slice(0, 16).replace("T", " ") : "Doğrulanmadı"}</div>
              ))}
            </details>
            {leagueMatchesLinks.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {leagueMatchesLinks.map((lnk) => (
                  <a
                    key={lnk.key}
                    href={lnk.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface/70 hover:bg-surface-raised border border-line/50 text-[11px] font-medium text-sky-300 hover:text-sky-200 transition-colors"
                  >
                    <span>{lnk.label}</span>
                    <ExternalLink size={10} />
                  </a>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="text-ink-3">Toplam</span>
              <span className="font-semibold text-white tabular-nums">{stats.total}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-ink-3">Oynandı</span>
              <span className="font-semibold text-ink tabular-nums">{stats.finished}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-ink-3">Gelecek</span>
              <span className="font-semibold text-ink tabular-nums">{stats.upcoming}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-ink-3">Eşleşmeyen</span>
              <span className="font-semibold text-ink tabular-nums">{unmappedTeams.length}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-ink-3">Girildi</span>
              <span className="font-semibold text-emerald-400 tabular-nums">{stats.enteredCount}</span>
            </div>
          </div>
        </header>

        {/* Sade Görünüm Sekmeleri */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/40 pb-2">
          <div className="flex flex-wrap items-center gap-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => setActiveView("workbench")}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeView === "workbench" ? "bg-surface-raised text-white font-semibold border border-line/60" : "text-ink-3 hover:text-white"
              }`}
            >
              <ListChecks size={13} />
              <span>Operatör İş Kuyruğu</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView("matches")}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                activeView === "matches" ? "bg-surface-raised text-white font-semibold border border-line/60" : "text-ink-3 hover:text-white"
              }`}
            >
              Checklist ({filteredMatches.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveView("fixture")}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeView === "fixture" ? "bg-surface-raised text-white font-semibold border border-line/60" : "text-ink-3 hover:text-white"
              }`}
            >
              <Calendar size={13} />
              <span>Fikstür ({filteredMatches.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView("unmapped")}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeView === "unmapped" ? "bg-surface-raised text-white font-semibold border border-line/60" : "text-ink-3 hover:text-white"
              }`}
            >
              <AlertTriangle size={13} />
              <span>Eşleşmeyen Takımlar ({unmappedTeams.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView("cli")}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeView === "cli" ? "bg-surface-raised text-white font-semibold border border-line/60" : "text-ink-3 hover:text-white"
              }`}
            >
              <Terminal size={13} />
              <span>Bot Komutları</span>
            </button>
          </div>

          {stats.enteredCount > 0 && (
            <button
              type="button"
              onClick={clearEntered}
              className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg bg-surface hover:bg-surface-raised border border-line/70 text-ink-2 hover:text-white cursor-pointer"
            >
              <RotateCcw size={12} />
              <span>Girildi İşaretlerini Sıfırla</span>
            </button>
          )}
        </div>

        {/* Ana İçerik + Opsiyonel Masaüstü Maç İnceleme Paneli */}
        {missingFixtures.length > 0 && (
          <details className="rounded-xl border border-amber-500/50 p-3 text-xs text-amber-300">
            <summary className="cursor-pointer font-semibold">TVF fikstüründe artık görünmeyen maçlar ({missingFixtures.length})</summary>
            <p className="mt-2">Bu maçların Volleybox bağlantısı korunur; silme veya Excel import işlemi otomatik yapılmaz. Resmî durumu kontrol edin.</p>
            <ul className="mt-2 space-y-2">
              {missingFixtures.map(m => <li key={m.league + m.id}>{m.league} · {m.date} · {m.title}{m.url && <> · <a href={m.url} target="_blank" rel="noopener noreferrer" className="underline">Volleybox</a></>}</li>)}
            </ul>
          </details>
        )}
        <div className={selectedMatch ? "grid grid-cols-1 lg:grid-cols-12 gap-4 items-start" : ""}>
          <div className={selectedMatch ? "lg:col-span-8 xl:col-span-8 min-w-0 space-y-4" : "space-y-4"}>
            {activeView === "workbench" && (
              <VolleyboxWorkbenchPanel
                matches={workbenchMatches}
                standings={workbenchStandings}
                initialWorkbenchData={initialWorkbenchData}
                city="Türkiye"
                title="Tüm Pro Ligler — Volleybox Operatör İş Kuyruğu"
                showLeagueFilter
                hideEnsureFullData
                onSelectMatch={handleSelectMatch}
              />
            )}

            {(activeView === "matches" || activeView === "fixture") && (
              <>
                {/* Filtre Çubuğu */}
                <div className="bg-surface border border-line/70 rounded-2xl p-3 flex flex-wrap items-center gap-2.5">
                  {/* Lig Filtresi */}
                  <div className="inline-flex items-center gap-1 bg-canvas p-1 rounded-xl border border-line/60 text-xs">
                    {(
                      [
                        ["all", "Tümü"],
                        ["sultanlar", "Sultanlar"],
                        ["efeler", "Efeler"],
                        ["1-lig", "K. 1. Lig"],
                        ["2-lig", "K. 2. Lig"],
                        ["erkekler-1-lig", "E. 1. Lig"],
                        ["erkekler-2-lig", "E. 2. Lig"],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setLeagueFilter(key)}
                        className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
                          leagueFilter === key ? "bg-amber-400 text-black" : "text-ink-2 hover:text-white"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {/* Durum Filtresi */}
                  <div className="inline-flex items-center gap-1 bg-canvas p-1 rounded-xl border border-line/60 text-xs">
                    {(
                      [
                        ["finished", "Skoru Girilmiş"],
                        ["upcoming", "Gelecek"],
                        ["unmapped", "Eşleşmeyen"],
                        ["all", "Tümü"],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setStatusFilter(key)}
                        className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
                          statusFilter === key ? "bg-emerald-400 text-black" : "text-ink-2 hover:text-white"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {/* Arama */}
                  <div className="relative flex-1 min-w-[200px]">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Takım, grup, tarih veya salon ara..."
                      className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-canvas border border-line/70 text-xs text-white placeholder:text-ink-3 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  {/* Girilenleri Gizle */}
                  <button
                    type="button"
                    onClick={() => setHideEntered((v) => !v)}
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl border cursor-pointer transition-colors ${
                      hideEntered
                        ? "bg-emerald-500/20 border-emerald-400/50 text-emerald-300"
                        : "bg-canvas border-line/70 text-ink-2 hover:text-white"
                    }`}
                  >
                    {hideEntered ? <EyeOff size={13} /> : <Eye size={13} />}
                    <span>Girilenleri Gizle</span>
                  </button>

                  {/* Volleybox Excel (.xlsx) İndir */}
                  {filteredMatches.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const exportMatches: Match[] = filteredMatches.map((m) => {
                          const existing = workbenchMatchMap.get(m.id);
                          if (existing) return existing;
                          return {
                            id: m.id,
                            city: m.sehir,
                            date: m.isoDate || m.tarih,
                            time: m.saat,
                            hall: m.salon,
                            category: m.leagueLabel,
                            age_group: "Büyük Kadınlar",
                            gender: "Kadın",
                            group: m.grupAdi,
                            match_no: m.id,
                            home_team: m.takimA,
                            away_team: m.takimB,
                            home_score: m.setA !== "" ? Number(m.setA) : null,
                            away_score: m.setB !== "" ? Number(m.setB) : null,
                            score: m.skor || null,
                            status: m.isFinished ? "finished" : "upcoming",
                            volleybox:
                              m.vbNameA || m.vbNameB
                                ? {
                                    synced: false,
                                    host_name: m.vbNameA,
                                    guest_name: m.vbNameB,
                                  }
                                : null,
                          };
                        });
                        downloadVolleyboxExcelFiles(
                          exportMatches,
                          `volleybox_import_${leagueFilter}_${statusFilter}`,
                          { allMatches: workbenchMatches }
                        );
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl border bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/40 text-emerald-300 cursor-pointer transition-colors"
                      title="Filtrelenen maçları Volleybox Excel (.xlsx) şablonuyla indir (200'lük parçalar)"
                    >
                      <FileSpreadsheet size={13} />
                      <span>Excel (.xlsx) İndir ({filteredMatches.length})</span>
                    </button>
                  )}
                </div>

                {/* Maç Satırları / Fikstür Tablosu (Lig -> Grup hiyerarşisiyle) */}
                {activeView === "fixture" ? (
                  <div className="space-y-4">
                    {visibleMatches.length === 0 ? (
                      <div className="bg-surface border border-line/70 rounded-2xl p-8 text-center text-sm text-ink-2">
                        Seçili filtrelere uygun maç bulunamadı.
                      </div>
                    ) : (
                      groupedVisibleMatches.map((leagueBucket) => {
                        const fixtureHref = LEAGUE_FIXTURE_PATHS[leagueBucket.leagueKey];
                        return (
                          <section key={`fix-${leagueBucket.leagueKey}`} className="space-y-2.5">
                            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-surface-raised/80 border border-line/80">
                              <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider text-amber-300">
                                {leagueBucket.leagueLabel}
                              </h2>
                              <div className="flex items-center gap-2.5">
                                <span className="text-[11px] font-mono font-bold text-ink-2 tabular-nums">
                                  {leagueBucket.totalCount} maç
                                </span>
                                {fixtureHref && (
                                  <Link
                                    href={fixtureHref}
                                    className="text-[11px] font-bold text-sky-300 hover:text-sky-200 underline underline-offset-2"
                                  >
                                    Lig Fikstürü →
                                  </Link>
                                )}
                              </div>
                            </div>
                            <div className="space-y-3 pl-0 sm:pl-2">
                              {leagueBucket.groups.map((grp) => {
                                const groupMatches = grp.items
                                  .map((item) => workbenchMatchMap.get(item.id))
                                  .filter((m): m is Match => Boolean(m));
                                if (groupMatches.length === 0) return null;
                                return (
                                  <FixtureTable
                                    key={`fix-${leagueBucket.leagueKey}-${grp.groupName}`}
                                    title={grp.groupName}
                                    subTitle={`${leagueBucket.leagueLabel} · ${groupMatches.length} maç`}
                                    matches={groupMatches}
                                    city="Türkiye"
                                    onSelectMatch={handleSelectMatch}
                                    isCollapsible
                                  />
                                );
                              })}
                            </div>
                          </section>
                        );
                      })
                    )}
                  </div>
                ) : (
                <div className="space-y-4">
                  {visibleMatches.length === 0 ? (
                    <div className="bg-surface border border-line/70 rounded-2xl p-8 text-center text-sm text-ink-2">
                      Seçili filtrelere uygun maç bulunamadı.
                    </div>
                  ) : (
                    groupedVisibleMatches.map((leagueBucket) => {
                      const fixtureHref = LEAGUE_FIXTURE_PATHS[leagueBucket.leagueKey];
                      return (
                      <section key={leagueBucket.leagueKey} className="space-y-2.5">
                        <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-surface-raised/80 border border-line/80">
                          <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider text-amber-300">
                            {leagueBucket.leagueLabel}
                          </h2>
                          <div className="flex items-center gap-2.5">
                            <span className="text-[11px] font-mono font-bold text-ink-2 tabular-nums">
                              {leagueBucket.totalCount} maç
                            </span>
                            {fixtureHref && (
                              <Link
                                href={fixtureHref}
                                className="text-[11px] font-bold text-sky-300 hover:text-sky-200 underline underline-offset-2"
                              >
                                Fikstür →
                              </Link>
                            )}
                          </div>
                        </div>

                        <div className="space-y-3 pl-0 sm:pl-2">
                          {leagueBucket.groups.map((grp) => (
                            <div key={`${leagueBucket.leagueKey}-${grp.groupName}`} className="space-y-1.5">
                              <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-canvas/80 border border-line/60">
                                <span className="text-[11px] font-bold text-sky-300">
                                  {grp.groupName}
                                </span>
                                <span className="text-[10px] font-mono text-ink-3 tabular-nums">
                                  {grp.items.length} maç
                                </span>
                              </div>

                              <div className="space-y-2">
                                {grp.items.map((m) => {
                      const isEntered = Boolean(enteredIds[m.id]);
                      const hasUnmapped = !m.vbNameA || !m.vbNameB;
                      const copyLineKey = `line-${m.id}`;
                      const standardMatch = workbenchMatchMap.get(m.id);
                      const isSelected = selectedMatch?.id === m.id;
                      const roundLabel = resolveVolleyboxExcelRound(
                        standardMatch ?? {
                          id: m.id,
                          date: m.isoDate || m.tarih,
                          time: m.saat,
                          hall: m.salon,
                          category: m.leagueLabel,
                          age_group: "Büyük Kadınlar",
                          gender: "Kadın",
                          group: m.grupAdi,
                          week: m.hafta,
                          match_no: m.id,
                          home_team: m.takimA,
                          away_team: m.takimB,
                          status: m.isFinished ? "finished" : "upcoming",
                        },
                        m.hafta
                      );

                      return (
                        <div
                          key={m.id}
                          className={`bg-surface border rounded-xl p-3 transition-colors ${
                            isSelected
                              ? "border-primary/70 ring-1 ring-primary/30"
                              : isEntered
                              ? "border-emerald-500/40 opacity-65"
                              : hasUnmapped
                              ? "border-rose-500/40"
                              : "border-line/70 hover:border-line"
                          }`}
                        >
                          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                            {/* Sol: Lig, Tarih, Takımlar */}
                            <div className="space-y-1.5 min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-2">
                                <span className="font-bold px-2 py-0.5 rounded bg-canvas border border-line/70 text-amber-300">
                                  {m.leagueLabel}
                                </span>
                                {m.grupAdi && <span className="text-ink-3">{m.grupAdi}</span>}
                                {m.hafta && <span className="text-ink-3">• {m.hafta}. Hafta</span>}
                                <span className="px-1.5 py-0.5 rounded bg-canvas border border-line/70 text-[10px] font-semibold text-amber-300">
                                  Tur: {roundLabel}
                                </span>
                                <span className="font-mono text-white font-semibold">
                                  {m.tarih} {m.saat}
                                </span>
                                {m.salon && <span className="text-ink-3 truncate max-w-[220px]">• {m.salon}</span>}
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-2">
                                {/* Ev Sahibi */}
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => copyText(m.vbNameA || m.takimA, `a-${m.id}`)}
                                    className="text-left font-bold text-sm text-white hover:text-amber-300 truncate cursor-pointer"
                                    title={`Kopyala: ${m.vbNameA || m.takimA}`}
                                  >
                                    {m.vbNameA || m.takimA}
                                  </button>
                                  {!m.vbNameA && (
                                    <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30">
                                      VB Yok
                                    </span>
                                  )}
                                  {copiedId === `a-${m.id}` && <Check size={12} className="text-emerald-400 shrink-0" />}
                                </div>

                                {/* Skor */}
                                <div className="flex items-center gap-2 justify-center">
                                  {m.isFinished ? (
                                    <span className="px-2.5 py-0.5 rounded-lg bg-amber-500/15 border border-amber-400/40 text-amber-300 font-mono font-black text-sm">
                                      {m.setA} - {m.setB}
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded-lg bg-canvas border border-line/60 text-ink-3 font-mono text-xs">
                                      vs
                                    </span>
                                  )}
                                </div>

                                {/* Konuk */}
                                <div className="flex items-center gap-1.5 min-w-0 sm:justify-end">
                                  {copiedId === `b-${m.id}` && <Check size={12} className="text-emerald-400 shrink-0" />}
                                  {!m.vbNameB && (
                                    <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30">
                                      VB Yok
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => copyText(m.vbNameB || m.takimB, `b-${m.id}`)}
                                    className="text-left sm:text-right font-bold text-sm text-white hover:text-amber-300 truncate cursor-pointer"
                                    title={`Kopyala: ${m.vbNameB || m.takimB}`}
                                  >
                                    {m.vbNameB || m.takimB}
                                  </button>
                                </div>
                              </div>

                              {m.setSonuclari.length > 0 && (
                                <div className="text-[11px] font-mono text-ink-2">
                                  Setler: {m.setSonuclari.join("  •  ")}
                                </div>
                              )}
                            </div>

                            {/* Sağ: Aksiyonlar */}
                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              {standardMatch && (
                                <button
                                  type="button"
                                  onClick={() => handleSelectMatch(standardMatch)}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                                    isSelected
                                      ? "bg-primary/20 border-primary/50 text-primary"
                                      : "bg-canvas hover:bg-surface-raised border-line/70 text-ink-2 hover:text-white"
                                  }`}
                                >
                                  <PanelRightOpen size={13} />
                                  <span>İncele</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => copyText(formatMatchCopyLine(m), copyLineKey)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-canvas hover:bg-surface-raised border border-line/70 text-xs font-semibold text-ink-2 hover:text-white cursor-pointer"
                              >
                                {copiedId === copyLineKey ? (
                                  <Check size={13} className="text-emerald-400" />
                                ) : (
                                  <ClipboardCopy size={13} />
                                )}
                                <span>{copiedId === copyLineKey ? "Kopyalandı" : "Satır Kopyala"}</span>
                              </button>

                              {m.tournamentUrl && (
                                <a
                                  href={m.tournamentUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-canvas hover:bg-surface-raised border border-line/70 text-xs font-semibold text-sky-300 hover:text-sky-200"
                                >
                                  <span>Volleybox</span>
                                  <ExternalLink size={12} />
                                </a>
                              )}

                              <button
                                type="button"
                                onClick={() => toggleEntered(m.id)}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                                  isEntered
                                    ? "bg-emerald-500 text-black border-emerald-400"
                                    : "bg-canvas hover:bg-emerald-500/15 border-line/70 text-ink-2 hover:text-emerald-300"
                                }`}
                              >
                                <CheckCircle2 size={13} />
                                <span>{isEntered ? "Girildi" : "Girildi İşaretle"}</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                              </div>
                            </div>
                          ))}
                        </div>
                      </section>
                      );
                    })
                  )}
                </div>
                )}

                  {filteredMatches.length > pageSize && (
                    <div className="pt-2 text-center">
                      <button
                        type="button"
                        onClick={() => setPageSize((s) => s + 100)}
                        className="px-4 py-2 rounded-xl bg-surface hover:bg-surface-raised border border-line/70 text-xs font-bold text-white cursor-pointer"
                      >
                        Daha Fazla Göster ({filteredMatches.length - pageSize} maç kaldı)
                      </button>
                    </div>
                  )}
              </>
            )}

            {activeView === "unmapped" && (
              <div className="bg-surface border border-line/70 rounded-2xl p-4 space-y-3">
                <h2 className="text-sm font-bold text-white">
                  Volleybox Eşleşmesi Eksik Takımlar ({unmappedTeams.length})
                </h2>
                {unmappedTeams.length === 0 ? (
                  <p className="text-xs text-emerald-300">Tüm takımlar Volleybox ile eşleştirilmiş durumda.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {unmappedTeams.map((t, i) => (
                      <div
                        key={`${t.leagueKey}-${t.teamName}-${i}`}
                        className="flex items-center justify-between gap-2 bg-canvas border border-line/60 rounded-xl px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">{t.teamName}</div>
                          <div className="text-[10px] text-ink-3">{t.leagueLabel}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyText(t.teamName, `unmap-${i}`)}
                          className="p-1.5 rounded-lg bg-surface hover:bg-surface-raised text-ink-2 hover:text-white cursor-pointer"
                          title="Takım adını kopyala"
                        >
                          {copiedId === `unmap-${i}` ? <Check size={13} className="text-emerald-400" /> : <ClipboardCopy size={13} />}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeView === "cli" && (
              <div className="bg-surface border border-line/70 rounded-2xl p-4 space-y-3">
                <h2 className="text-sm font-bold text-white">TVF → Volleybox CLI Komutları</h2>
                <div className="space-y-2 text-xs font-mono">
                  {[
                    ["Tüm pro ligleri çek", "python scripts/scrape_pro_leagues.py --all"],
                    ["Volleybox maçlarını senkronize et", "python scripts/sync_volleybox_matches.py"],
                    ["Eksik maçları Volleybox'a gönder (Pro)", "python scripts/push_volleybox_matches.py --pro"],
                    ["Bot sağlık kontrolü", "python scripts/check_bot_health.py --pro"],
                  ].map(([label, cmd], idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-2 bg-canvas border border-line/60 rounded-xl px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-sans text-ink-3 mb-0.5">{label}</div>
                        <div className="text-emerald-300 truncate">{cmd}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyText(cmd, `cmd-${idx}`)}
                        className="px-2.5 py-1.5 rounded-lg bg-surface hover:bg-surface-raised border border-line/70 text-ink-2 hover:text-white cursor-pointer shrink-0"
                      >
                        {copiedId === `cmd-${idx}` ? "Kopyalandı" : "Kopyala"}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {selectedMatch && (
            <aside
              aria-label="Maç Detay Paneli"
              className="hidden lg:block lg:col-span-4 xl:col-span-4 sticky top-16 max-h-[calc(100vh-5rem)] overflow-y-auto custom-scrollbar bg-surface border border-line/80 rounded-2xl shadow-lg"
            >
              <MatchInspectorPanel
                match={selectedMatch}
                allMatches={workbenchMatches}
                standings={workbenchStandings}
                onClose={handleCloseInspector}
              />
            </aside>
          )}
        </div>
      </main>

      <MobileMatchDrawer
        isOpen={isMobileDrawerOpen}
        match={selectedMatch}
        onClose={handleCloseMobileDrawer}
        allMatches={workbenchMatches}
        standings={workbenchStandings}
      />
    </div>
  );
};

