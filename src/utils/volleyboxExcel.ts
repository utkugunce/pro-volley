import type { Match } from "@/types/fixture";
import { getMatchForfeitInfo } from "@/utils/forfeit";
import { trLower } from "@/utils/turkishLocale";
import {
  getResolvedVolleyboxExcelTeamName,
  getResolvedVolleyboxHallName,
  resolveVolleyboxLeagueMapping,
} from "@/utils/volleyboxWorkbench";

export const VOLLEYBOX_EXCEL_SHEET_NAME = "Matches";
export const VOLLEYBOX_EXCEL_MAX_ROWS = 200;
export const VOLLEYBOX_EXCEL_HEADERS = [
  "Gender",
  "Date",
  "Time",
  "Tournament",
  "Season",
  "Round",
  "Home team",
  "Away team",
  "Home sets",
  "Away sets",
  "Arena",
] as const;

export type VolleyboxExcelCell = string | number | null | undefined;
export type VolleyboxExcelRow = [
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

/** Derives Volleybox season string (e.g. "2026/27") from YYYY-MM-DD match date. */
export function resolveVolleyboxExcelSeason(isoDate: string): string {
  const m = (isoDate || "").trim().match(/^(\d{4})-(\d{2})-\d{2}$/);
  if (!m) return "2026/27";
  const year = parseInt(m[1], 10);
  const month = parseInt(m[2], 10);
  const startYear = month >= 7 ? year : year - 1;
  return `${startYear}/${String((startYear + 1) % 100).padStart(2, "0")}`;
}

/** Returns Volleybox's exact ordinal suffix (including 12nd and 13rd). */
export function volleyboxOrdinal(n: number): string {
  if (n === 11) return "11th";
  if (n === 12) return "12nd";
  if (n === 13) return "13rd";
  const rem = n % 10;
  if (rem === 1) return `${n}st`;
  if (rem === 2) return `${n}nd`;
  if (rem === 3) return `${n}rd`;
  return `${n}th`;
}

/** Converts DD.MM.YYYY or YYYY-MM-DD to YYYY-MM-DD, or empty string if invalid. */
export function toIsoDate(rawDate?: string): string {
  const s = (rawDate || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const parts = s.split(".");
  if (parts.length === 3 && parts[2].length === 4) {
    return `${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`;
  }
  return "";
}

/** Normalizes HH:MM to HH:MM:00 for Volleybox Excel import. */
export function formatExcelTime(rawTime?: string): string {
  const s = (rawTime || "").trim();
  if (!s || s === "--:--" || s === "-" || s === "TBD") return "";
  if (/^\d{2}:\d{2}$/.test(s)) return `${s}:00`;
  if (/^\d{2}:\d{2}:\d{2}$/.test(s)) return s;
  return "";
}

/** Returns true when hall is placeholder/unannounced ("Açıklanacak", "TBD", "-", empty). */
export function isUnannouncedHall(hall?: string | null): boolean {
  const clean = trLower((hall || "").trim());
  return !clean || clean === "tbd" || clean === "-" || clean.includes("açıklanacak") || clean.includes("aciklanacak");
}

function getTodayIstanbulIso(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Istanbul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

/** Resolves the exact Volleybox Tournament name (without trailing season). */
export function resolveVolleyboxExcelTournament(match: Match): string {
  const mapping = resolveVolleyboxLeagueMapping(match.category || "", match.city);
  if (mapping?.base_name?.trim()) {
    return mapping.base_name.trim();
  }

  const catLower = trLower(match.category || "");
  if (catLower.includes("sultanlar")) return "Turkish League";
  if (catLower.includes("efeler")) return "Turkish League";
  if (catLower.includes("erkekler") && (catLower.includes("1. lig") || catLower.includes("1.lig"))) {
    return "Türkiye Erkekler Voleybol 1. Ligi";
  }
  if (catLower.includes("erkekler") && (catLower.includes("2. lig") || catLower.includes("2.lig"))) {
    return "Türkiye Erkekler Voleybol 2. Ligi";
  }
  if (catLower.includes("1. lig") || catLower.includes("1.lig")) {
    return "Türkiye Kadınlar Voleybol 1. Ligi";
  }
  if (catLower.includes("2. lig") || catLower.includes("2.lig")) {
    return "Türkiye Kadınlar Voleybol 2. Ligi";
  }

  if (mapping?.matched_as) {
    return mapping.matched_as.replace(/\s+20\d{2}[/-]\d{2}$/, "").trim();
  }
  return (match.category || "Unknown Tournament").trim();
}

const VOLLEYBOX_ROUND_CASE_OVERRIDES: Record<string, string> = {
  "1st round - Group D": "1st Round - Group D",
  "3rd round - Group D": "3rd Round - Group D",
  "3rd round - Group I": "3rd Round - Group I",
  "3rd round - Group J": "3rd Round - Group J",
  "4th round - Group C": "4th Round - Group C",
  "4th round - Group D": "4th Round - Group D",
  "5th round - Group C": "5th Round - Group C",
  "5th round - Group D": "5th Round - Group D",
  "5th round - Group E": "5th round - Groupe E",
  "6th round - Group C": "6th Round - Group C",
  "6th round - Group D": "6th Round - Group D",
  "6th round - Group E": "6th round - Groupe E",
  "7th round - Group E": "7th round - Groupe E",
  "15th round - Group A": "15th Round - Group A",
  "15th round - Group B": "15th Round - Group B",
  "16th round - Group A": "16th Round - Group A",
  "16th round - Group B": "16th Round - Group B",
  "17th round - Group A": "17th Round - Group A",
  "17th round - Group B": "17th Round - Group B",
  "18th round - Group A": "18th Round - Group A",
  "18th round - Group B": "18th Round - Group B",
  "19th round - Group A": "19th Round - Group A",
  "19th round - Group B": "19th Round - Group B",
  "20th round - Group A": "20th Round - Group A",
  "20th round - Group B": "20th Round - Group B",
  "21st round - Group A": "21st Round - Group A",
  "21st round - Group B": "21st Round - Group B",
  "22nd round - Group A": "22nd Round - Group A",
  "22nd round - Group B": "22nd Round - Group B",
};

/** Maps TVF group and optional week info to an allowed Volleybox Excel Round string. */
export function resolveVolleyboxExcelRound(match: Match, weekHint?: string): string {
  const catLower = trLower(match.category || "");
  const groupRaw = (match.group || "").trim();
  const groupLower = trLower(groupRaw);
  const weekSource = (weekHint || match.week || groupRaw).trim();
  const weekMatch = weekSource.match(/(\d+)\s*\.\s*hafta/i) || weekSource.match(/^(\d+)$/);
  const weekNum = weekMatch ? parseInt(weekMatch[1], 10) : null;

  const grpLetterMatch =
    groupRaw.toUpperCase().match(/\b([A-J])\b/) ||
    groupRaw.toUpperCase().match(/^([A-J])\s*GRUB/);
  const grpNumMatch = groupRaw.match(/(\d+)/);

  // 1. Play-off / eleme turları
  if (groupLower.includes("yarı final") || groupLower.includes("yari final")) {
    if (grpLetterMatch) return `Semi Final - Group ${grpLetterMatch[1]}`;
    if (grpNumMatch) return `Semi Final - Group ${parseInt(grpNumMatch[1], 10)}`;
    return "Semi Final";
  }
  if (groupLower.includes("çeyrek final") || groupLower.includes("ceyrek final") || groupLower.includes("quarter")) {
    if (grpLetterMatch && grpLetterMatch[1] <= "H") {
      return `Quarter Final - Group ${grpLetterMatch[1]}`;
    }
    return "Quarter Final";
  }
  if (groupLower.includes("3.'lük") || groupLower.includes("3.lük") || groupLower.includes("3-4")) {
    return "3rd place match";
  }
  if (groupLower.includes("play-off") || groupLower.includes("playoff")) {
    if (grpLetterMatch) return `Playoff Group ${grpLetterMatch[1]}`;
    return "Play-Off";
  }
  if (groupLower.includes("final")) {
    if (grpLetterMatch) return `Final - Group ${grpLetterMatch[1]}`;
    if (grpNumMatch) return `Final - Group ${parseInt(grpNumMatch[1], 10)}`;
    return "final";
  }

  // 2. Kadınlar 2. Ligi (Group 1..16)
  if (catLower.includes("2. lig") || catLower.includes("2.lig")) {
    return grpNumMatch ? `Group ${parseInt(grpNumMatch[1], 10)}` : "1st round";
  }

  // 3. Çok gruplu lig (A..J Grubu) + hafta
  const isSingleGroup =
    catLower.includes("sultanlar") ||
    catLower.includes("efeler") ||
    (catLower.includes("erkekler") && (catLower.includes("1. lig") || catLower.includes("1.lig")));
  if (grpLetterMatch && !isSingleGroup) {
    const letter = grpLetterMatch[1];
    if (weekNum && weekNum >= 1 && weekNum <= 28) {
      const candidate = `${volleyboxOrdinal(weekNum)} round - Group ${letter}`;
      return VOLLEYBOX_ROUND_CASE_OVERRIDES[candidate] || candidate;
    }
    return `Group ${letter}`;
  }

  // 4. Sayısal grup (1..64. Grup)
  if (grpNumMatch && !isSingleGroup && !weekSource.match(/hafta/i)) {
    return `Group ${parseInt(grpNumMatch[1], 10)}`;
  }

  // 5. Normal sezon haftaları (Sultanlar vb.)
  if (weekNum && weekNum >= 1 && weekNum <= 36) {
    return `regular season - ${volleyboxOrdinal(weekNum)} round`;
  }

  return "1st round";
}

function parseSets(match: Match): [number | null, number | null] {
  if (
    typeof match.home_score === "number" &&
    typeof match.away_score === "number" &&
    (match.home_score > 0 || match.away_score > 0)
  ) {
    return [match.home_score, match.away_score];
  }
  const scoreStr = (match.score || "").trim();
  const m = scoreStr.match(/^(\d+)\s*[-:]\s*(\d+)$/);
  if (m) {
    const a = parseInt(m[1], 10);
    const b = parseInt(m[2], 10);
    if (a > 0 || b > 0) return [a, b];
  }

  const forfeit = getMatchForfeitInfo(match);
  if (forfeit.isForfeit && forfeit.winner) {
    return forfeit.winner === "home" ? [3, 0] : [0, 3];
  }

  return [null, null];
}

export interface BuildVolleyboxExcelOptions {
  allMatches?: Match[];
  todayIso?: string;
}

/** Converts Match objects to Volleybox Excel rows following Volleybox import rules. */
export function buildVolleyboxExcelRows(
  matches: Match[],
  options: BuildVolleyboxExcelOptions = {}
): VolleyboxExcelRow[] {
  const todayIso = options.todayIso || getTodayIstanbulIso();
  const refMatches = options.allMatches || matches;
  const rows: VolleyboxExcelRow[] = [];

  for (const m of matches) {
    const isoDate = toIsoDate(m.date);
    if (!isoDate) continue;
    if (isUnannouncedHall(m.hall)) continue;

    const [homeSets, awaySets] = parseSets(m);
    const isPlayed = homeSets !== null && awaySets !== null;
    // Volleybox geçmiş tarihli skorsuz maç girişine izin vermez
    if (!isPlayed && isoDate < todayIso) continue;

    const homeTeam = getResolvedVolleyboxExcelTeamName(
      m.home_team,
      m.category,
      m.city,
      m.volleybox?.host_name
    ).trim();
    const awayTeam = getResolvedVolleyboxExcelTeamName(
      m.away_team,
      m.category,
      m.city,
      m.volleybox?.guest_name
    ).trim();
    if (!homeTeam || !awayTeam) continue;

    const arena = getResolvedVolleyboxHallName(
      m.hall || "",
      m.city,
      refMatches,
      m.volleybox?.vb_hall ?? undefined
    );
    if (!arena || arena === "-") continue;

    const gender = trLower(m.gender || "").includes("erkek") ? "Men" : "Women";
    rows.push([
      gender,
      isoDate,
      formatExcelTime(m.time),
      resolveVolleyboxExcelTournament(m),
      resolveVolleyboxExcelSeason(isoDate),
      resolveVolleyboxExcelRound(m),
      homeTeam,
      awayTeam,
      homeSets,
      awaySets,
      arena,
    ]);
  }
  return rows.sort((a, b) => a[1].localeCompare(b[1]) || a[2].localeCompare(b[2]));
}

/** Splits rows into Volleybox-compliant batches of at most 200 matches. */
export function chunkVolleyboxExcelRows(
  rows: VolleyboxExcelRow[],
  maxRows = VOLLEYBOX_EXCEL_MAX_ROWS
): VolleyboxExcelRow[][] {
  const chunks: VolleyboxExcelRow[][] = [];
  for (let i = 0; i < rows.length; i += maxRows) {
    chunks.push(rows.slice(i, i + maxRows));
  }
  return chunks;
}

// --- Minimal zero-dependency OOXML (.xlsx) writer ---

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function colRef(colIdx: number, rowNum: number): string {
  let col = "";
  let n = colIdx + 1;
  while (n > 0) {
    const rem = (n - 1) % 26;
    col = String.fromCharCode(65 + rem) + col;
    n = Math.floor((n - 1) / 26);
  }
  return `${col}${rowNum}`;
}

function buildSheetXml(
  headers: readonly string[],
  rows: readonly (readonly VolleyboxExcelCell[])[]
): string {
  const rowXml: string[] = [];
  const allRows: readonly (readonly VolleyboxExcelCell[])[] = [headers, ...rows];

  allRows.forEach((row, rIdx) => {
    const rowNum = rIdx + 1;
    const cellsXml: string[] = [];
    row.forEach((val, cIdx) => {
      if (val === null || val === undefined || val === "") return;
      const ref = colRef(cIdx, rowNum);
      if (typeof val === "number" && Number.isFinite(val)) {
        cellsXml.push(`<c r="${ref}"><v>${val}</v></c>`);
      } else {
        const styleAttr = rIdx === 0 ? ' s="1"' : "";
        cellsXml.push(
          `<c r="${ref}" t="inlineStr"${styleAttr}><is><t>${escapeXml(String(val))}</t></is></c>`
        );
      }
    });
    rowXml.push(`<row r="${rowNum}">${cellsXml.join("")}</row>`);
  });

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    `<dimension ref="A1:K${allRows.length}"/>` +
    `<sheetData>${rowXml.join("")}</sheetData>` +
    "</worksheet>"
  );
}

function buildSeasonsSheetXml(): string {
  const seasons: string[] = [];
  for (let y = 2031; y >= 2020; y--) {
    const next = String((y + 1) % 100).padStart(2, "0");
    seasons.push(`${y}/${next}`);
  }
  const rowsXml = seasons
    .map(
      (s, idx) =>
        `<row r="${idx + 1}"><c r="A${idx + 1}" t="inlineStr"><is><t>${s}</t></is></c></row>`
    )
    .join("");
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    `<dimension ref="A1:A${seasons.length}"/>` +
    `<sheetData>${rowsXml}</sheetData>` +
    "</worksheet>"
  );
}

interface ZipEntry {
  name: string;
  data: Uint8Array;
}

function buildStoreZip(entries: ZipEntry[]): Uint8Array {
  const enc = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const data = entry.data;
    const crc = crc32(data);

    const local = new Uint8Array(30 + nameBytes.length + data.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);
    local.set(data, 30 + nameBytes.length);
    localParts.push(local);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centralParts.push(central);

    offset += local.length;
  }

  const centralSize = centralParts.reduce((sum, p) => sum + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalSize);
  let pos = 0;
  for (const p of localParts) {
    out.set(p, pos);
    pos += p.length;
  }
  for (const p of centralParts) {
    out.set(p, pos);
    pos += p.length;
  }
  out.set(eocd, pos);
  return out;
}

/** Builds a valid .xlsx workbook binary with a single sheet named "Matches". */
export function buildVolleyboxXlsxBytes(rows: readonly VolleyboxExcelRow[]): Uint8Array {
  const enc = new TextEncoder();
  const contentTypes =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
    '<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    "</Types>";

  const rootRels =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    "</Relationships>";

  const workbook =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    `<sheets><sheet name="${escapeXml(VOLLEYBOX_EXCEL_SHEET_NAME)}" sheetId="1" state="visible" r:id="rId1"/><sheet name="Seasons" sheetId="2" state="hidden" r:id="rId2"/></sheets>` +
    "</workbook>";

  const workbookRels =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>' +
    '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    "</Relationships>";

  const styles =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
    '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    "</styleSheet>";

  const sheet1 = buildSheetXml(VOLLEYBOX_EXCEL_HEADERS, rows);
  const sheet2 = buildSeasonsSheetXml();

  return buildStoreZip([
    { name: "[Content_Types].xml", data: enc.encode(contentTypes) },
    { name: "_rels/.rels", data: enc.encode(rootRels) },
    { name: "xl/workbook.xml", data: enc.encode(workbook) },
    { name: "xl/_rels/workbook.xml.rels", data: enc.encode(workbookRels) },
    { name: "xl/styles.xml", data: enc.encode(styles) },
    { name: "xl/worksheets/sheet1.xml", data: enc.encode(sheet1) },
    { name: "xl/worksheets/sheet2.xml", data: enc.encode(sheet2) },
  ]);
}

/** Triggers browser download of one or more <=200-row Volleybox .xlsx files. */
export function downloadVolleyboxExcelFiles(
  matches: Match[],
  filenamePrefix = "volleybox_import",
  options: BuildVolleyboxExcelOptions = {}
): number {
  const rows = buildVolleyboxExcelRows(matches, options);
  if (rows.length === 0) return 0;

  const chunks = chunkVolleyboxExcelRows(rows, VOLLEYBOX_EXCEL_MAX_ROWS);
  const stamp = getTodayIstanbulIso();

  chunks.forEach((chunk, idx) => {
    const bytes = buildVolleyboxXlsxBytes(chunk);
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const part = chunks.length > 1 ? `_part${idx + 1}` : "";
    a.href = url;
    a.download = `${filenamePrefix}_${stamp}${part}.xlsx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  return rows.length;
}
