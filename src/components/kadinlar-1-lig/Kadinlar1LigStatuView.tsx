"use client";

import React from "react";
import {
  ProLeagueStatuView,
  type ProLeagueStatuConfig,
} from "@/components/league/ProLeagueStatuView";

const K1_STATU_CONFIG: ProLeagueStatuConfig = {
  iconBgClass: "bg-primary/15 text-primary",
  title: "2026-2027 TVF Arabica Coffee House Kadınlar Voleybol 1. Ligi Resmi Statüsü",
  countBadge: (totalTeams) => `2 Grup (A & B) • ${totalTeams} Kulüp`,
  subtitle:
    "Türkiye Voleybol Federasyonu Arabica Coffee House Kadınlar Voleybol 1. Ligi lig etabı, yarı final/final yükselme ve düşme kuralları",
  officialUrl: "https://tvf.org.tr/lig/kadinlar-1-ligi",
  stages: [
    {
      badgeText: "1. Aşama",
      badgeClass: "text-primary bg-primary/10 border-primary/25",
      metaText: "2 Grup • 28 Takım",
      title: "Lig Etabı (Normal Sezon)",
      description: (
        <>
          İki devreli deplasmanlı lig usulü. Gruplarında{" "}
          <span className="text-amber-400 font-bold">ilk 4 sırayı</span> alan toplam 8 takım Yarı
          Final&apos;e yükselir.
        </>
      ),
      footerLeftText: "8 Takım Yarı Finalde",
      footerLeftClass: "text-amber-400",
      footerIcon: "check",
      footerRightText: "Son 2'şer Düşer",
      footerRightClass: "text-rose-400 font-medium",
    },
    {
      badgeText: "2. Aşama",
      badgeClass: "text-blue-400 bg-blue-400/10 border-blue-400/25",
      metaText: "8 Takım (2 Grup)",
      title: "Yarı Final Etabı",
      description:
        "Gruplarını 1-4 bitiren takımlar federasyonun belirlediği ilde 4'erli iki gruba ayrılarak tek devreli lig usulü karşılaşır.",
      footerLeftText: "İlk 2'ler Finale",
      footerLeftClass: "text-blue-400",
      footerIcon: "award",
      footerRightText: "4 Takım Çıkar",
    },
    {
      badgeText: "3. Aşama",
      badgeClass: "text-amber-400 bg-amber-400/10 border-amber-400/25",
      metaText: "4 Takım",
      title: "Final Etabı & Yükselme",
      description: (
        <>
          Yarı finallerden gelen 4 takım tek devreli lig usulü oynar. İlk 2 sırayı alan kulüpler{" "}
          <span className="text-amber-400 font-bold">Vodafone Sultanlar Ligi&apos;ne</span> yükselir.
        </>
      ),
      footerLeftText: "2 Takım Yükselir",
      footerLeftClass: "text-amber-400",
      footerIcon: "trophy",
      footerRightText: "Sultanlar Ligi",
      footerRightClass: "text-amber-300 font-bold",
    },
    {
      badgeText: "Düşme Hattı",
      badgeClass: "text-rose-400 bg-rose-400/10 border-rose-400/25",
      metaText: "4 Takım",
      title: "2. Lig'e Düşme",
      description:
        "A ve B gruplarını 13. ve 14. sırada tamamlayan son 2'şer takım (toplam 4 kulüp) Kadınlar 2. Ligi'ne düşer.",
      footerLeftText: "Toplam 4 Takım",
      footerLeftClass: "text-rose-400",
      footerIcon: "shield",
      footerRightText: "Kadınlar 2. Ligi",
    },
  ],
};

interface Kadinlar1LigStatuViewProps {
  totalTeams?: number;
}

export const Kadinlar1LigStatuView: React.FC<Kadinlar1LigStatuViewProps> = ({
  totalTeams = 28,
}) => <ProLeagueStatuView config={K1_STATU_CONFIG} totalTeams={totalTeams} />;
