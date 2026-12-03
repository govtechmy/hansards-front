import { ArchiveMMS, PenggalMMS, Sitting } from "@lib/types";

/**
 * Pembantu katalog Majlis Mengangkat Sumpah (MMS)
 *
 * Bentuk data MMS daripada hansard-mod-api: tarikh parlimen dan penggal ialah
 * `null`, tiada mesyuarat, `sitting_list` terus di bawah penggal. Semua
 * semakan data tidak sah dikumpulkan di sini supaya komponen tidak perlu
 * mengandaikan data sentiasa betul.
 */

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const NUMERIC_KEY = /^\d+$/;

/** Tarikh sitting mesti `YYYY-MM-DD` dan wujud dalam kalendar (contoh: 2026-02-30 ditolak). */
export const isValidSittingDate = (date: unknown): date is string => {
  if (typeof date !== "string") return false;
  const match = DATE_PATTERN.exec(date);
  if (!match) return false;
  const [year, month, day] = [
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
  ];
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
};

/**
 * Senarai term MMS yang wujud, daripada `api/sitting/list?house=majlis-mengangkat-sumpah`.
 * Memulangkan senarai kosong jika respons bukan senarai. Disusun menaik.
 */
export const getMmsTerms = (takwim: unknown): string[] => {
  if (!Array.isArray(takwim)) return [];
  const terms = new Set<number>();
  for (const item of takwim) {
    const term = Number(item?.term);
    if (Number.isInteger(term) && term > 0) terms.add(term);
  }
  return Array.from(terms)
    .sort((a, b) => a - b)
    .map(String);
};

type Getter = (
  route: string,
  params?: Record<string, any>
) => Promise<{ data?: any }>;

/**
 * Ambil arkib MMS: senarai term daripada `api/sitting/list`, kemudian satu
 * panggilan `api/catalogue` bagi setiap term. Tiada term (respons kosong)
 * memulangkan arkib kosong. Jika mana-mana panggilan gagal, ralat dilontar
 * supaya ISR mengekalkan halaman terakhir yang baik, sama seperti halaman
 * katalog dewan lain.
 */
export const loadMmsArchive = async (get: Getter): Promise<ArchiveMMS> => {
  const house = "majlis-mengangkat-sumpah";
  const takwim = await get("api/sitting/list", { house });
  const terms = getMmsTerms(takwim?.data);

  const results = await Promise.all(
    terms.map(term => get("api/catalogue/", { house, term }))
  );

  const archive: ArchiveMMS = {};
  results.forEach((res, i) => {
    const list = res?.data?.catalogue_list;
    if (list && typeof list === "object" && list[terms[i]])
      archive[terms[i]] = list[terms[i]];
  });
  return archive;
};

/** Buang sitting tanpa tarikh sah atau nama fail, dan tarikh berulang (kunci React mesti unik). */
export const cleanSittings = (list: unknown): Sitting[] => {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  return list
    .filter((s): s is Sitting => {
      if (!s || typeof s !== "object") return false;
      if (!isValidSittingDate(s.date)) return false;
      if (typeof s.filename !== "string" || s.filename.length === 0)
        return false;
      if (seen.has(s.date)) return false;
      seen.add(s.date);
      return true;
    })
    .sort((a, b) => a.date.localeCompare(b.date));
};

/** Julat tahun daripada sitting (API MMS tiada tarikh pada parlimen/penggal). */
export const yearRangeOf = (sittings: Sitting[]): string => {
  if (sittings.length === 0) return "";
  const years = sittings.map(s => Number(s.date.substring(0, 4)));
  const start = Math.min(...years);
  const end = Math.max(...years);
  return start === end ? ` (${start})` : ` (${start} - ${end})`;
};

export type MmsCatalogueTerm = {
  id: string;
  yearRange: string;
  penggal: { id: string; yearRange: string; sitting_list: Sitting[] }[];
};

const byIdDesc = (a: string, b: string) => Number(b) - Number(a);

/**
 * Susun arkib MMS untuk paparan: term dan penggal menurun, sitting menaik.
 * Term atau penggal tanpa sitting sah dibuang.
 */
export const buildMmsCatalogue = (archive: ArchiveMMS): MmsCatalogueTerm[] => {
  if (!archive || typeof archive !== "object") return [];

  return Object.keys(archive)
    .filter(term => NUMERIC_KEY.test(term))
    .sort(byIdDesc)
    .map(term => {
      const node = archive[term];
      const sessions: Record<string, unknown> =
        node && typeof node === "object" ? node : {};

      const penggal = Object.keys(sessions)
        .filter(id => NUMERIC_KEY.test(id))
        .sort(byIdDesc)
        .map(id => {
          const session = sessions[id] as PenggalMMS | null;
          const sitting_list = cleanSittings(session?.sitting_list);
          return { id, sitting_list, yearRange: yearRangeOf(sitting_list) };
        })
        .filter(s => s.sitting_list.length > 0);

      return {
        id: term,
        penggal,
        yearRange: yearRangeOf(penggal.flatMap(s => s.sitting_list)),
      };
    })
    .filter(p => p.penggal.length > 0);
};
