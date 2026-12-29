// Dipakai oleh cari MP. Jangan tambah MMS di sini: Figma hanya menetapkan tab
// MMS bagi Carian Kata Kunci, dan MMS bukan Ahli Parlimen/parti biasa.
export const DEWANS = ["semua", "dewan-negara", "dewan-rakyat", "kamar-khas"];

/**
 * Tab Dewan pada Carian Kata Kunci, mengikut susunan Figma. MMS berasingan
 * daripada `DEWANS` supaya ia tidak muncul secara tidak diminta di /cari-mp.
 */
export const KEYWORD_DEWANS = [
  "semua",
  "dewan-negara",
  "majlis-mengangkat-sumpah",
  "dewan-rakyat",
  "kamar-khas",
];

export const keywordDewanTranslationKey = (
  key: string,
  wording: "full" | "short" = "full"
) =>
  key === "majlis-mengangkat-sumpah"
    ? `majlis_mengangkat_sumpah_${wording === "short" ? "carian" : "penuh"}`
    : key.replace(/-/g, "_");

export const ALL_PARTIES = "all_parties";
export const ALL_PARTIES2 = "all_parties2";

export const ALL_AGES = "all_ages";
export const ALL_AGES2 = "all_ages2";
export const AGES = ["18-29", "30-39", "40-49", "50-59", "60-69", "70"];

export const BOTH_GENDERS = "both_genders";
export const BOTH_GENDERS2 = "both_genders2";

export const GENDERS = [BOTH_GENDERS, "m", "f"];

export const ALL_ETHNICITIES = "all_ethnicities";
export const ETHNICITIES = [
  ALL_ETHNICITIES,
  "bumiputera",
  "chinese",
  "indian",
  "other",
];
