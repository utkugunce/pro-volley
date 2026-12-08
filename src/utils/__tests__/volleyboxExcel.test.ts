import { describe, expect, it } from "vitest";
import type { Match } from "@/types/fixture";
import {
  VOLLEYBOX_EXCEL_HEADERS,
  VOLLEYBOX_EXCEL_MAX_ROWS,
  buildVolleyboxExcelRows,
  buildVolleyboxXlsxBytes,
  chunkVolleyboxExcelRows,
  resolveVolleyboxExcelRound,
  resolveVolleyboxExcelTournament,
  volleyboxOrdinal,
} from "@/utils/volleyboxExcel";

describe("volleyboxExcel", () => {
  it("formats Volleybox ordinals including 12nd and 13rd", () => {
    expect(volleyboxOrdinal(1)).toBe("1st");
    expect(volleyboxOrdinal(2)).toBe("2nd");
    expect(volleyboxOrdinal(3)).toBe("3rd");
    expect(volleyboxOrdinal(4)).toBe("4th");
    expect(volleyboxOrdinal(11)).toBe("11th");
    expect(volleyboxOrdinal(12)).toBe("12nd");
    expect(volleyboxOrdinal(13)).toBe("13rd");
    expect(volleyboxOrdinal(21)).toBe("21st");
    expect(volleyboxOrdinal(22)).toBe("22nd");
    expect(volleyboxOrdinal(23)).toBe("23rd");
  });

  it("resolves exact Volleybox tournament and round names for pro leagues", () => {
    const sultanlarMatch: Match = {
      id: "s1",
      date: "22.11.2026",
      time: "19:00",
      hall: "Burhan Felek",
      category: "Vodafone Sultanlar Ligi",
      age_group: "Büyük Kadınlar",
      gender: "Kadın",
      group: "12. Hafta",
      match_no: "s1",
      home_team: "Fenerbahçe Medicana",
      away_team: "VakıfBank",
      home_score: 3,
      away_score: 1,
      status: "finished",
    };
    expect(resolveVolleyboxExcelTournament(sultanlarMatch)).toBe("Turkish League");
    expect(resolveVolleyboxExcelRound(sultanlarMatch)).toBe("regular season - 12nd round");

    const lig1Match: Match = {
      id: "l1",
      date: "2026-11-22",
      time: "14:00",
      hall: "TVF 50. Yıl",
      category: "Arabica Coffee House Kadınlar Voleybol 1. Ligi",
      age_group: "Büyük Kadınlar",
      gender: "Kadın",
      group: "B Grubu",
      match_no: "l1",
      home_team: "İlbank",
      away_team: "Karşıyaka",
      status: "upcoming",
    };
    expect(resolveVolleyboxExcelTournament(lig1Match)).toBe("Türkiye Kadınlar Voleybol 1. Ligi");
    expect(resolveVolleyboxExcelRound(lig1Match, "7")).toBe("7th round - Group B");

    const lig2Match: Match = {
      id: "l2",
      date: "22.11.2026",
      time: "15:00",
      hall: "Talat Özkarslı",
      category: "Kadınlar 2. Ligi",
      age_group: "Büyük Kadınlar",
      gender: "Kadın",
      group: "14. Grup",
      match_no: "l2",
      home_team: "Takım A",
      away_team: "Takım B",
      status: "upcoming",
    };
    expect(resolveVolleyboxExcelTournament(lig2Match)).toBe("Türkiye Kadınlar Voleybol 2. Ligi");
    expect(resolveVolleyboxExcelRound(lig2Match)).toBe("Group 14");
  });

  it("builds rows with numeric sets for played matches and null sets for upcoming matches", () => {
    const matches: Match[] = [
      {
        id: "m1",
        date: "22.11.2026",
        time: "19:00",
        hall: "Burhan Felek",
        category: "Vodafone Sultanlar Ligi",
        age_group: "Büyük Kadınlar",
        gender: "Kadın",
        group: "4. Hafta",
        match_no: "m1",
        home_team: "Fenerbahçe",
        away_team: "Galatasaray",
        home_score: 3,
        away_score: 0,
        status: "finished",
        volleybox: {
          synced: false,
          host_name: "Fenerbahçe Medicana",
          guest_name: "Galatasaray Daikin",
        },
      },
      {
        id: "m2",
        date: "29.11.2026",
        time: "17:00",
        hall: "VakıfBank Spor Sarayı",
        category: "Vodafone Sultanlar Ligi",
        age_group: "Büyük Kadınlar",
        gender: "Kadın",
        group: "5. Hafta",
        match_no: "m2",
        home_team: "VakıfBank",
        away_team: "Eczacıbaşı",
        status: "upcoming",
      },
    ];

    const rows = buildVolleyboxExcelRows(matches, { todayIso: "2026-11-25" });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual([
      "Women",
      "2026-11-22",
      "19:00:00",
      "Turkish League",
      "2026/27",
      "regular season - 4th round",
      "Fenerbahçe Medicana",
      "Galatasaray Daikin",
      3,
      0,
      "TVF Burhan Felek Vestel Voleybol Salonu",
    ]);
    expect(rows[1][8]).toBeNull();
    expect(rows[1][9]).toBeNull();
  });

  it("chunks rows into batches of at most 200 matches and builds a valid xlsx zip", () => {
    expect(VOLLEYBOX_EXCEL_HEADERS).toHaveLength(11);
    const sampleRow = [
      "Women",
      "2026-11-22",
      "19:00:00",
      "Turkish League",
      "2026/27",
      "regular season - 4th round",
      "Team A",
      "Team B",
      3,
      1,
      "Arena",
    ] as [
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      number | null,
      number | null,
      string,
    ];

    const rows = Array.from({ length: 205 }, () => sampleRow);
    const chunks = chunkVolleyboxExcelRows(rows, VOLLEYBOX_EXCEL_MAX_ROWS);
    expect(chunks).toHaveLength(2);
    expect(chunks[0]).toHaveLength(200);
    expect(chunks[1]).toHaveLength(5);

    const bytes = buildVolleyboxXlsxBytes([sampleRow]);
    // PK\x03\x04 ZIP local file header
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);
    const text = new TextDecoder().decode(bytes);
    expect(text).toContain('name="Matches"');
    expect(text).toContain('name="Seasons"');
    expect(text).toContain('<dimension ref="A1:K2"/>');
    expect(text).toContain("xl/worksheets/sheet1.xml");
    expect(text).toContain("xl/worksheets/sheet2.xml");
    expect(text).toContain("Turkish League");
  });

  it("skips unannounced halls and past unscored matches", () => {
    const matches: Match[] = [
      {
        id: "skip-hall",
        date: "2026-11-29",
        time: "15:00",
        hall: "Açıklanacak",
        category: "Vodafone Sultanlar Ligi",
        age_group: "Büyük Kadınlar",
        gender: "Kadın",
        group: "6. Hafta",
        match_no: "skip-hall",
        home_team: "Team A",
        away_team: "Team B",
        status: "upcoming",
      },
      {
        id: "skip-tbd",
        date: "2026-11-29",
        time: "15:00",
        hall: "TBD",
        category: "Vodafone Sultanlar Ligi",
        age_group: "Büyük Kadınlar",
        gender: "Kadın",
        group: "6. Hafta",
        match_no: "skip-tbd",
        home_team: "Team A",
        away_team: "Team B",
        status: "upcoming",
      },
      {
        id: "skip-past-unscored",
        date: "2026-11-20",
        time: "15:00",
        hall: "Burhan Felek",
        category: "Vodafone Sultanlar Ligi",
        age_group: "Büyük Kadınlar",
        gender: "Kadın",
        group: "5. Hafta",
        match_no: "skip-past-unscored",
        home_team: "Team A",
        away_team: "Team B",
        status: "upcoming",
      },
      {
        id: "keep-future",
        date: "2026-11-29",
        time: "15:00",
        hall: "Burhan Felek",
        category: "Vodafone Sultanlar Ligi",
        age_group: "Büyük Kadınlar",
        gender: "Kadın",
        group: "6. Hafta",
        match_no: "keep-future",
        home_team: "Team A",
        away_team: "Team B",
        status: "upcoming",
      },
    ];

    const rows = buildVolleyboxExcelRows(matches, { todayIso: "2026-11-25" });
    expect(rows).toHaveLength(1);
    expect(rows[0][1]).toBe("2026-11-29");
    expect(rows[0][8]).toBeNull();
    expect(rows[0][9]).toBeNull();
  });

  it("outputs 3-0 or 0-3 for forfeit matches even when set scores are 0-0", () => {
    const matches: Match[] = [
      {
        id: "forfeit-home",
        date: "2026-11-20",
        time: "14:00",
        hall: "Burhan Felek",
        category: "Kadınlar 1. Ligi",
        age_group: "Büyük Kadınlar",
        gender: "Kadın",
        group: "A Grubu",
        match_no: "forfeit-home",
        home_team: "Team A",
        away_team: "Team B",
        home_score: 0,
        away_score: 0,
        set_scores: ["25-0", "25-0", "25-0"],
        status: "finished",
      },
      {
        id: "forfeit-away",
        date: "2026-11-20",
        time: "16:00",
        hall: "Burhan Felek",
        category: "Kadınlar 1. Ligi",
        age_group: "Büyük Kadınlar",
        gender: "Kadın",
        group: "A Grubu",
        match_no: "forfeit-away",
        home_team: "Team C",
        away_team: "Team D",
        home_score: 0,
        away_score: 0,
        set_scores: ["0-25", "0-25", "0-25"],
        status: "finished",
      },
    ];

    const rows = buildVolleyboxExcelRows(matches, { todayIso: "2026-11-25" });
    expect(rows).toHaveLength(2);
    expect(rows[0][8]).toBe(3);
    expect(rows[0][9]).toBe(0);
    expect(rows[1][8]).toBe(0);
    expect(rows[1][9]).toBe(3);
  });

  it("resolves play-off, semi-final, 3rd place, final, and default 1st round", () => {
    const base: Match = {
      id: "r1",
      date: "2026-11-22",
      time: "19:00",
      hall: "Burhan Felek",
      category: "Vodafone Sultanlar Ligi",
      age_group: "Büyük Kadınlar",
      gender: "Kadın",
      group: "",
      match_no: "r1",
      home_team: "Team A",
      away_team: "Team B",
      status: "upcoming",
    };

    expect(resolveVolleyboxExcelRound({ ...base, group: "Play-Off Çeyrek Final" })).toBe("Quarter Final");
    expect(resolveVolleyboxExcelRound({ ...base, group: "Play-Off Etabı" })).toBe("Play-Off");
    expect(resolveVolleyboxExcelRound({ ...base, group: "Yarı Final" })).toBe("Semi Final");
    expect(resolveVolleyboxExcelRound({ ...base, group: "3.'lük Maçı" })).toBe("3rd place match");
    expect(resolveVolleyboxExcelRound({ ...base, group: "Final Etabı" })).toBe("final");
    expect(resolveVolleyboxExcelRound({ ...base, group: "" })).toBe("1st round");

    const lig1 = { ...base, category: "Arabica Coffee House Kadınlar Voleybol 1. Ligi", group: "A Grubu" };
    expect(resolveVolleyboxExcelRound(lig1, "15")).toBe("15th Round - Group A");
    expect(resolveVolleyboxExcelRound({ ...lig1, group: "B Grubu" }, "16")).toBe("16th Round - Group B");
    expect(resolveVolleyboxExcelRound({ ...lig1, group: "E Grubu" }, "7")).toBe("7th round - Groupe E");
  });

  it("resolves arena from synced vb_hall across allMatches", () => {
    const syncedMatch: Match = {
      id: "synced-1",
      city: "Ankara",
      date: "2026-11-15",
      time: "14:00",
      hall: "Başkent Spor Salonu",
      category: "Kadınlar 1. Ligi",
      age_group: "Büyük Kadınlar",
      gender: "Kadın",
      group: "A Grubu",
      match_no: "synced-1",
      home_team: "Team X",
      away_team: "Team Y",
      status: "finished",
      home_score: 3,
      away_score: 1,
      volleybox: {
        synced: true,
        vb_hall: "Başkent Voleybol Salonu",
      },
    };
    const unsyncedMatch: Match = {
      id: "unsynced-1",
      city: "Ankara",
      date: "2026-11-29",
      time: "14:00",
      hall: "Başkent Spor Salonu",
      category: "Kadınlar 1. Ligi",
      age_group: "Büyük Kadınlar",
      gender: "Kadın",
      group: "A Grubu",
      match_no: "unsynced-1",
      home_team: "Team Z",
      away_team: "Team W",
      status: "upcoming",
    };

    const rows = buildVolleyboxExcelRows([unsyncedMatch], {
      allMatches: [syncedMatch, unsyncedMatch],
      todayIso: "2026-11-25",
    });
    expect(rows).toHaveLength(1);
    expect(rows[0][10]).toBe("Başkent Voleybol Salonu");
  });

  it("uses canonical Volleybox H1 base_name instead of sponsored matched_as or host_name", () => {
    const matches: Match[] = [
      {
        id: "base-1",
        city: "İstanbul",
        date: "2026-11-29",
        time: "19:00",
        hall: "Burhan Felek",
        category: "Vodafone Sultanlar Ligi",
        age_group: "Büyük Kadınlar",
        gender: "Kadın",
        group: "7. Hafta",
        match_no: "base-1",
        home_team: "FENERBAHÇE MEDICANA",
        away_team: "GALATASARAY DAIKIN",
        status: "upcoming",
        volleybox: {
          synced: false,
          host_name: "Fenerbahçe Medicana",
          guest_name: "Galatasaray Daikin",
        },
      },
      {
        id: "base-2",
        city: "İzmir",
        date: "2026-11-29",
        time: "16:00",
        hall: "TVF Atatürk",
        category: "Arabica Coffee House Kadınlar Voleybol 1. Ligi",
        age_group: "Büyük Kadınlar",
        gender: "Kadın",
        group: "A Grubu",
        match_no: "base-2",
        home_team: "KARŞIYAKA",
        away_team: "VAKIFBANK",
        status: "upcoming",
      },
    ];

    const rows = buildVolleyboxExcelRows(matches, { todayIso: "2026-11-25" });
    expect(rows).toHaveLength(2);
    expect(rows[0][6]).toBe("Karşıyaka SK");
    expect(rows[0][7]).toBe("Vakıfbank II");
    expect(rows[1][6]).toBe("Fenerbahçe");
    expect(rows[1][7]).toBe("Galatasaray");
  });

  it("formats Men gender and tournament/round names for Erkekler 1. Ligi and 2. Ligi", () => {
    const e1Match: Match = {
      id: "e1-1",
      date: "2026-11-29",
      time: "14:00",
      hall: "TVF 50. Yıl",
      category: "Arabica Coffee House Erkekler Voleybol 1. Ligi",
      age_group: "Büyük Erkekler",
      gender: "Erkek",
      group: "Genel",
      week: "8",
      match_no: "e1-1",
      home_team: "Team A",
      away_team: "Team B",
      status: "upcoming",
    };
    const e2Match: Match = {
      id: "e2-1",
      date: "2026-11-29",
      time: "16:00",
      hall: "Burhan Felek",
      category: "Erkekler 2. Ligi",
      age_group: "Büyük Erkekler",
      gender: "Erkek",
      group: "Grup 3",
      match_no: "e2-1",
      home_team: "Team C",
      away_team: "Team D",
      status: "upcoming",
    };

    const rows = buildVolleyboxExcelRows([e1Match, e2Match], { todayIso: "2026-11-25" });
    expect(rows).toHaveLength(2);
    expect(rows[0][0]).toBe("Men");
    expect(rows[0][3]).toBe("Türkiye Erkekler Voleybol 1. Ligi");
    expect(rows[0][5]).toBe("regular season - 8th round");
    expect(rows[1][0]).toBe("Men");
    expect(rows[1][3]).toBe("Türkiye Erkekler Voleybol 2. Ligi");
    expect(rows[1][5]).toBe("Group 3");
  });

  it("formats Men gender and Turkish League tournament/round names for Efeler Ligi", () => {
    const efelerMatch: Match = {
      id: "ef-1",
      date: "2026-11-29",
      time: "17:00",
      hall: "Burhan Felek",
      category: "SMS Grup Efeler Ligi",
      age_group: "Büyük Erkekler",
      gender: "Erkek",
      group: "Lig Etabı",
      week: "9",
      match_no: "ef-1",
      home_team: "Halkbank",
      away_team: "Ziraat Bankkart",
      status: "upcoming",
    };

    const rows = buildVolleyboxExcelRows([efelerMatch], { todayIso: "2026-11-25" });
    expect(rows).toHaveLength(1);
    expect(rows[0][0]).toBe("Men");
    expect(rows[0][3]).toBe("Turkish League");
    expect(rows[0][5]).toBe("regular season - 9th round");
  });
});
