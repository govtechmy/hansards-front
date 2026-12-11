import { Fragment, useContext, useEffect, useMemo } from "react";
import { SearchContext, SearchEventContext } from "./context";
import { getMatchText } from "./match-text";
import { Remarkable } from "remarkable";
import RemarkableReactRenderer from "remarkable-react";
import { cn } from "@lib/helpers";

/**
 * Senarai seperti `(i)`, `(ii)`, `(iii)` tidak dikenali sebagai ordered list
 * oleh Markdown. Ia datang daripada extraction PDF sebagai satu perenggan
 * dengan line break biasa, yang Remarkable kemudian ringkaskan menjadi ruang.
 *
 * Hadkan pembetulan ini kepada anotasi yang benar-benar mempunyai sekurang-
 * kurangnya dua item Roman. Jangan hidupkan `breaks: true` pada renderer
 * seluruh dokumen: itu akan mengubah setiap line break dalam semua ucapan.
 */
const MANUAL_ROMAN_ITEM = /^\s*\([ivxlcdm]+\)\s+/iu;
const INLINE_MANUAL_ROMAN_ITEM_SOURCE = "\\([ivxlcdm]+\\)\\s+";

/**
 * Item Roman tanpa marker: `split` mengelakkan regex global yang menyimpan
 * lastIndex antara panggilan dan berfungsi untuk bentuk berbaris serta rata.
 */
const manualRomanItems = (text: string): string[] =>
  text
    .split(new RegExp(INLINE_MANUAL_ROMAN_ITEM_SOURCE, "iu"))
    .slice(1)
    .map(item => item.trim())
    .filter(Boolean);

/**
 * Extraction lama kadang-kadang mengekalkan setiap item Roman pada baris
 * sendiri, kadang-kadang meratakannya menjadi satu perenggan:
 *
 *   `(i) Akta A; (ii) Akta B; (iii) Akta C;`
 *
 * Kedua-duanya mewakili senarai PDF, bukan prosa biasa. Hadkan padanan supaya
 * tidak memecahkan rujukan undang-undang yang kebetulan mengandungi `(i)`:
 * teks mesti **bermula** dengan `(i)` dan mempunyai sekurang-kurangnya dua
 * marker Roman.
 */
export const isManualRomanList = (text: string): boolean => {
  if (!MANUAL_ROMAN_ITEM.test(text)) return false;
  return manualRomanItems(text).length >= 2;
};

/**
 * Tukar senarai Roman manual kepada Markdown ordered list sebenar.
 *
 * Dengan `<br>` sahaja, browser melihat semua item sebagai satu <p>; hanging
 * indent hanya berfungsi pada baris pertama perenggan, jadi `(ii)` tersasar ke
 * kanan daripada `(i)`. Membina `1.`, `2.`, `3.` memberi setiap item <li>
 * sendiri. CSS `manual-list` kemudian menukar marker HTML itu kepada lower-
 * roman (`i`, `ii`, `iii`) dan browser menyusun semua marker pada lajur sama.
 *
 * Marker asal Roman dibuang kerana nombor Roman dijana semula oleh CSS. Isi
 * item, termasuk `;` sebelum marker seterusnya, dikekalkan.
 */
export const normaliseManualRomanList = (text: string): string =>
  manualRomanItems(text)
    .map((item, index) => `${index + 1}. ${item}`)
    .join("\n");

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
