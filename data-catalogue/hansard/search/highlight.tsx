import { Fragment, useContext, useEffect, useMemo } from "react";
import { SearchContext, SearchEventContext } from "./context";
import { getMatchText } from "./match-text";
import { Remarkable } from "remarkable";
import RemarkableReactRenderer from "remarkable-react";
import { cn } from "@lib/helpers";

const MANUAL_ROMAN_ITEM = /^\s*\([ivxlcdm]+\)\s+/iu;
const ROMAN_MARKER_SOURCE = "\\(([ivxlcdm]+)\\)\\s+";

type RomanListItem = {
  /** Marker asal termasuk kurungan, contoh `(iii)` */
  marker: string;
  /** Nilai HTML `<li value>`, contoh `(iii)` -> 3 */
  value: number;
  /** Kandungan asal selepas marker, tanpa menukar susunan atau perkataan */
  content: string;
};

export type ManualRomanList = { items: RomanListItem[] };

const ROMAN_DIGIT: Record<string, number> = {
  I: 1,
  V: 5,
  X: 10,
  L: 50,
  C: 100,
  D: 500,
  M: 1000,
};

/**
 * Tukar Roman canonical kepada integer tanpa jadual nombor tertentu.
 * `toRoman()` digunakan sebagai semakan canonical supaya bentuk seperti
 * `(iiii)`, `(vx)` dan `(ixv)` tidak diterima sebagai list.
 */
const romanToInteger = (roman: string): number | null => {
  const upper = roman.toUpperCase();
  if (!/^[IVXLCDM]+$/.test(upper)) return null;

  let value = 0;
  for (let i = 0; i < upper.length; i++) {
    const current = ROMAN_DIGIT[upper[i]];
    const next = ROMAN_DIGIT[upper[i + 1]] ?? 0;
    value += current < next ? -current : current;
  }

  const numerals: Array<[number, string]> = [
    [1000, "M"],
    [900, "CM"],
    [500, "D"],
    [400, "CD"],
    [100, "C"],
    [90, "XC"],
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let remaining = value;
  let canonical = "";
  for (const [amount, symbol] of numerals) {
    while (remaining >= amount) {
      canonical += symbol;
      remaining -= amount;
    }
  }

  return canonical === upper ? value : null;
};

type RomanMarker = {
  marker: string;
  value: number;
  markerStart: number;
  contentStart: number;
  /** Cara marker ini dipisahkan daripada item sebelumnya */
  boundary: "start" | "newline" | "semicolon";
};

/**
 * Ambil marker Roman yang berada pada sempadan struktur yang jelas sahaja.
 *
 * Marker pertama mesti bermula pada teks (selepas ruang kosong). Marker
 * berikutnya mesti didahului newline/perenggan atau semicolon, bukan perkataan
 * seperti `dan`. Ini mengelakkan `(iii) ... dan (iv) ...` dalam prosa daripada
 * dipecahkan menjadi list.
 */
const contextualRomanMarkers = (text: string): RomanMarker[] => {
  const markerRe = new RegExp(ROMAN_MARKER_SOURCE, "giu");
  const markers: RomanMarker[] = [];
  let match: RegExpExecArray | null;

  while ((match = markerRe.exec(text))) {
    const markerStart = match.index;
    const before = text.slice(0, markerStart);
    const boundary =
      before.trim() === ""
        ? "start"
        : /\r?\n\s*$/.test(before)
          ? "newline"
          : /;\s*$/.test(before)
            ? "semicolon"
            : null;
    const value = romanToInteger(match[1]);

    if (boundary && value !== null) {
      markers.push({
        marker: `(${match[1]})`,
        value,
        markerStart,
        contentStart: markerStart + match[0].length,
        boundary,
      });
    }
  }

  return markers;
};

/**
 * Kenal pasti senarai Roman dengan konteks struktur, bukan marker semata-mata.
 *
 * - item pertama mesti pada awal teks;
 * - ada sekurang-kurangnya dua marker sah;
 * - setiap marker selepas yang pertama muncul selepas newline atau semicolon.
 *
 * Nombor sengaja tidak perlu berturutan: list sah boleh bermula `(iii)` atau
 * melangkau daripada `(ii)` kepada `(v)`. Jika struktur tidak jelas, `null`
 * dipulangkan supaya kandungan asal tidak diubah.
 */
export const parseManualRomanList = (text: string): ManualRomanList | null => {
  if (!MANUAL_ROMAN_ITEM.test(text)) return null;

  const markers = contextualRomanMarkers(text);
  if (markers.length < 2 || markers[0].boundary !== "start") return null;
  if (markers.slice(1).some(marker => marker.boundary === "start")) return null;

  const items = markers.map((marker, index) => {
    const end = markers[index + 1]?.markerStart ?? text.length;
    const content = text.slice(marker.contentStart, end).trim();
    return { marker: marker.marker, value: marker.value, content };
  });

  // Item kosong menunjukkan struktur yang tak jelas atau extraction rosak.
  return items.every(item => item.content) ? { items } : null;
};

export function highlightKeyword(text: string, id: string) {
  const { activeId, searchValue } = useContext(SearchContext);
  const { onUpdateMatchList } = useContext(SearchEventContext);

  const matchData = useMemo(
    () =>
      searchValue && searchValue.length > 1
        ? getMatchText(searchValue, text)
        : text,
    [searchValue, text]
  );

  useEffect(() => {
    if (typeof matchData === "object") {
      const matchIds = matchData.matches.map((_, i) => ({
        id: `${id}_${i}`,
        idCount: i,
      }));
      onUpdateMatchList(matchIds);
    } else onUpdateMatchList([]);
  }, [matchData]);

  if (typeof matchData === "string") return <>{text}</>;
  else {
    return (
      <>
        {matchData.slices.map((speech, i) => {
          const matchId = `${id}_${i}`;
          const isHighlighted = matchId === activeId;

          return (
            <Fragment key={matchId}>
              {speech}
              {i < matchData.matches.length && (
                <mark
                  id={matchId}
                  className={
                    isHighlighted
                      ? "bg-bg-primary-500 text-white"
                      : "bg-[#DDD6B0] text-black"
                  }
                >
                  {matchData.matches[i]}
                </mark>
              )}
            </Fragment>
          );
        })}
      </>
    );
  }
}

export function highlightKeywordMarkdown(
  text: string,
  id: string,
  inline: boolean = false
) {
  const { searchValue } = useContext(SearchContext);
  const { onUpdateMatchList } = useContext(SearchEventContext);

  const matchData = useMemo(
    () =>
      searchValue && searchValue.length > 1
        ? getMatchText(
            searchValue.trim(),
            text.replaceAll("*", "").replaceAll("**", "") // omit asterisk to allow matching during search
          )
        : text,
    [searchValue, text]
  );

  useEffect(() => {
    if (typeof matchData === "object") {
      const matchIds = matchData.matches.map((_, i) => ({
        id: `${id}_${i}`,
        idCount: i,
      }));
      onUpdateMatchList(matchIds);
    } else onUpdateMatchList([]);
  }, [matchData]);

  const md = new Remarkable();
  md.inline.ruler.enable(["mark"]);
  md.renderer = new RemarkableReactRenderer({
    /**
     * Remarkable menyimpan nombor awal senarai bernombor pada token `order`.
     * `remarkable-react` tidak memindahkan token itu secara lalai (`order:
     * false`), lalu setiap <ol> React bermula semula pada 1 walaupun markdown
     * asal bermula dengan 4 atau 13. Itu berlaku apabila transkrip memecahkan
     * satu senarai PDF kepada beberapa rekod Speech/timestamp.
     *
     * Petakan `order` kepada atribut HTML `start`, bukan `order: true`:
     * <ol start="4"> ialah atribut standard yang browser guna untuk bermula
     * di 4; <ol order="4"> bukan.
     */
    remarkableProps: {
      order: "start",
    },
    components: {
      mark: ({ children }: { children: string[] }) => {
        let { activeId } = useContext(SearchContext);
        const child = children[0];
        const separator_idx = child.indexOf("-");
        const matchId = child.slice(0, separator_idx);
        const isHighlighted = matchId === activeId;
        return (
          <mark
            id={matchId}
            className={cn(
              isHighlighted
                ? "bg-bg-primary-500 text-white"
                : "bg-[#DDD6B0] text-black"
            )}
          >
            {child.slice(separator_idx + 1)}
          </mark>
        );
      },
    },
  }) as any;

  if (typeof matchData === "string")
    return inline ? md.renderInline(matchData) : md.render(matchData);
  else {
    let str = "";
    for (let i = 0; i < matchData.slices.length; i++) {
      if (i === matchData.slices.length - 1) str += matchData.slices[i];
      else {
        str += `${matchData.slices[i]}==${id}_${i}-${matchData.matches[i]}==`;
        if (str.includes("====")) str = str.replace("====", "==‎==");
      }
    }
    return inline ? md.renderInline(str) : md.render(str);
  }
}
