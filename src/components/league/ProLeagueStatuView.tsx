"use client";

import React from "react";
import {
  ExternalLink,
  Trophy,
  CheckCircle2,
  Award,
  ShieldAlert,
} from "lucide-react";

export type StatuStageIcon = "check" | "trophy" | "award" | "shield";

export interface ProLeagueStatuStage {
  badgeText: string;
  badgeClass: string;
  metaText: string;
  title: string;
  description: React.ReactNode;
  footerLeftText: string;
  footerLeftClass: string;
  footerIcon: StatuStageIcon;
  footerRightText: string;
  footerRightClass?: string;
}

export interface ProLeagueStatuConfig {
  iconBgClass: string;
  title: string;
  countBadge: (totalTeams: number) => string;
  subtitle: string;
  officialUrl: string;
  stages: ProLeagueStatuStage[];
}

const FOOTER_ICON_MAP: Record<StatuStageIcon, React.ReactNode> = {
  check: <CheckCircle2 size={12} />,
  trophy: <Trophy size={12} />,
  award: <Award size={12} />,
  shield: <ShieldAlert size={12} />,
};

export interface ProLeagueStatuViewProps {
  config: ProLeagueStatuConfig;
  totalTeams: number;
}

export const ProLeagueStatuView: React.FC<ProLeagueStatuViewProps> = ({
  config,
  totalTeams,
}) => {
  return (
    <div className="space-y-4 max-w-6xl mx-auto">
      {/* 1. Üst Başlık & Resmi Sayfa Butonu */}
      <div className="bg-surface border border-line rounded-xl p-4 sm:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${config.iconBgClass}`}>
            <Trophy size={18} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-bold text-ink tracking-tight">
                {config.title}
              </h2>
              <span className="text-[11px] px-2 py-0.5 rounded-md bg-surface-muted text-ink-2 border border-line font-mono tabular-nums font-bold">
                {config.countBadge(totalTeams)}
              </span>
            </div>
            <p className="text-xs text-ink-3 mt-0.5">{config.subtitle}</p>
          </div>
        </div>

        <a
          href={config.officialUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-primary hover:bg-primary-hover text-primary-fg text-xs font-bold transition-colors shrink-0"
        >
          <span>Resmi TVF Sayfası</span>
          <ExternalLink size={13} />
        </a>
      </div>

      {/* 2. Lig Aşamaları & Yol Haritası */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        {config.stages.map((stage) => (
          <div
            key={stage.title}
            className="bg-surface border border-line rounded-xl p-4 flex flex-col justify-between"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${stage.badgeClass}`}>
                  {stage.badgeText}
                </span>
                <span className="text-[10px] font-mono text-ink-3">{stage.metaText}</span>
              </div>
              <h3 className="text-sm font-bold text-ink">{stage.title}</h3>
              <p className="text-xs text-ink-2 leading-relaxed">{stage.description}</p>
            </div>
            <div className="mt-4 pt-2.5 border-t border-line flex items-center justify-between text-[11px]">
              <span className={`font-bold flex items-center gap-1 ${stage.footerLeftClass}`}>
                {FOOTER_ICON_MAP[stage.footerIcon]}
                {stage.footerLeftText}
              </span>
              <span className={`text-[10px] ${stage.footerRightClass ?? "text-ink-3"}`}>
                {stage.footerRightText}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* 3. Puan ve Sıralama Kriterleri */}
      <div className="bg-surface border border-line rounded-xl p-4 sm:p-5 space-y-3">
        <h3 className="text-sm font-bold text-ink">Resmi TVF Puanlama &amp; Eşitlik Bozma Sistemi</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
          <div className="p-3 rounded-lg bg-surface-muted border border-line">
            <p className="font-bold text-emerald-400">3-0 ve 3-1 Galibiyet</p>
            <p className="text-ink-2 text-[11px] mt-0.5">
              Kazanan takıma <strong className="text-ink">3 puan</strong>, kaybedene 0 puan verilir.
            </p>
          </div>
          <div className="p-3 rounded-lg bg-surface-muted border border-line">
            <p className="font-bold text-emerald-400">3-2 Galibiyet</p>
            <p className="text-ink-2 text-[11px] mt-0.5">
              Kazanan takıma <strong className="text-ink">2 puan</strong>, kaybedene <strong className="text-ink">1 puan</strong> verilir.
            </p>
          </div>
          <div className="p-3 rounded-lg bg-surface-muted border border-line">
            <p className="font-bold text-primary">1. Eşitlik Bozma: Galibiyet</p>
            <p className="text-ink-2 text-[11px] mt-0.5">
              Puan eşitliğinde öncelikle daha fazla <strong className="text-ink">galibiyet</strong> alan öne geçer.
            </p>
          </div>
          <div className="p-3 rounded-lg bg-surface-muted border border-line">
            <p className="font-bold text-primary">2. ve 3. Eşitlik: Oranlar</p>
            <p className="text-ink-2 text-[11px] mt-0.5">
              Galibiyet de eşitse sırasıyla <strong className="text-ink">Set Oranı</strong> ve ardından <strong className="text-ink">Sayı Oranı</strong> belirleyicidir.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
