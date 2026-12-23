"use client";

import React from "react";
import {
  ProLeagueStatuView,
  type ProLeagueStatuConfig,
} from "@/components/league/ProLeagueStatuView";

const SULTANLAR_STATU_CONFIG: ProLeagueStatuConfig = {
  iconBgClass: "bg-amber-400/15 text-amber-400",
  title: "2026-2027 TVF Vodafone Sultanlar Ligi Resmi Statüsü",
  countBadge: (totalTeams) => `${totalTeams} Kulüp • Tek Grup`,
  subtitle:
    "Türkiye Voleybol Federasyonu Vodafone Sultanlar Ligi lig etabı, şampiyonluk/klasman play-off ve düşme kuralları",
  officialUrl: "https://tvf.org.tr/lig/sultanlar-ligi",
  stages: [
    {
      badgeText: "1. Aşama",
      badgeClass: "text-primary bg-primary/10 border-primary/25",
      metaText: "14 Takım",
      title: "Lig Etabı (Normal Sezon)",
      description:
        "İki devreli deplasmanlı lig usulü (26 Hafta). İlk 4 takım Şampiyonluk Play-off'una, 5-8 arası Klasman Etabı'na kalır.",
      footerLeftText: "İlk 4 Play-off",
      footerLeftClass: "text-amber-400",
      footerIcon: "check",
      footerRightText: "Son 2 Düşer",
      footerRightClass: "text-rose-400 font-medium",
    },
    {
      badgeText: "2. Aşama",
      badgeClass: "text-amber-400 bg-amber-400/10 border-amber-400/25",
      metaText: "4 Takım",
      title: "Şampiyonluk Play-off (1-4)",
      description:
        "1-4 ve 2-3 eşleşmeleri 3 maç üzerinden oynanır. Galip gelenler Final serisine (3 galibiyet alan şampiyon) yükselir.",
      footerLeftText: "Türkiye Şampiyonu",
      footerLeftClass: "text-amber-400",
      footerIcon: "trophy",
      footerRightText: "CEV Şampiyonlar Ligi",
    },
    {
      badgeText: "3. Aşama",
      badgeClass: "text-blue-400 bg-blue-400/10 border-blue-400/25",
      metaText: "4 Takım",
      title: "Klasman Etabı (5-8)",
      description:
        "5-8 ve 6-7 eşleşmeleri üzerinden oynanır. Kazananlar 5/6, kaybedenler 7/8 maçları yaparak Avrupa kupası biletlerini alır.",
      footerLeftText: "Avrupa Biletleri",
      footerLeftClass: "text-blue-400",
      footerIcon: "award",
      footerRightText: "CEV & Challenge Cup",
    },
    {
      badgeText: "Düşme Hattı",
      badgeClass: "text-rose-400 bg-rose-400/10 border-rose-400/25",
      metaText: "2 Takım",
      title: "1. Lig'e Düşme",
      description:
        "Lig etabını (normal sezonu) 13. ve 14. sırada bitiren son 2 kulüp doğrudan Arabica Coffee House Kadınlar Voleybol 1. Ligi'ne düşer.",
      footerLeftText: "13. ve 14. Sıra",
      footerLeftClass: "text-rose-400",
      footerIcon: "shield",
      footerRightText: "Arabica Kadınlar 1. Ligi",
    },
  ],
};

interface SultanlarLigiStatuViewProps {
  totalTeams?: number;
}

export const SultanlarLigiStatuView: React.FC<SultanlarLigiStatuViewProps> = ({
  totalTeams = 14,
}) => <ProLeagueStatuView config={SULTANLAR_STATU_CONFIG} totalTeams={totalTeams} />;
