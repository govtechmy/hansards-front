import { DateCard, Section } from "@components/index";
import ExcerptList, {
  Excerpt,
} from "@dashboards/home/excerpts/excerpt-list-item";
import { useTranslation } from "@hooks/useTranslation";
import { ParsedUrlQuery } from "querystring";
import { Dewan } from "@lib/types";
import groupBy from "lodash/groupBy";
import Link from "next/link";
import Paginator from "@components/Paginator";
import { setSearchParams } from "@lib/utils";
import { barPeriod } from "@lib/bar-period";
import { useRouter } from "next/router";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@components/MydsSelectFix/MydsSelectFix";
import { Tag } from "@components/Tag";

/**
 * Excerpts
 * @overview Status: In-development
 */

export interface ExcerptsProps {
  count: number;
  excerpts: Excerpt[] | FlatSitting[];
  name?: string;
  query: ParsedUrlQuery;
  variant?: "compact" | "default";
  isExactMatch?: boolean;
  /** The word that was really searched. Defaults to `query.q` when omitted */
  keyword?: string;
}

interface FlatSitting {
  index: number;
  date: string;
  term: number;
  session: number;
  /** `null` untuk sitting MMS, yang tiada nombor mesyuarat */
  meeting: number | null;
  house: number;
}

const formatGraphDate = (
  value: string | string[] | undefined,
  language: string
) => {
  if (typeof value !== "string") return undefined;
  const period = barPeriod(value);
  if (!period) return undefined;

  return period.from.toLocaleDateString(language, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const Excerpts = ({
  count,
  excerpts,
  name,
  query,
  variant = "default",
  isExactMatch = false,
  keyword,
}: ExcerptsProps) => {
  const { t, i18n } = useTranslation(["enum", "home"]);
  const { q, dewan, page, page_size, graf_mula, graf_akhir } = query;
  const graphStartDate = formatGraphDate(graf_mula, i18n.language);
  const graphEndDate = formatGraphDate(graf_akhir, i18n.language);
  const graphDate = graphStartDate
    ? graphEndDate && graphEndDate !== graphStartDate
      ? `${graphStartDate} – ${graphEndDate}`
      : graphStartDate
    : undefined;
  const referenceHeading = graphDate
    ? t("home:excerpts_on", { count, date: graphDate })
    : t("home:excerpts", { count });
  // The links below must carry the word that was really searched, which can
  // differ from `q` when the backend corrected a misspelling
  const searchedKeyword = keyword ?? String(q);
  const router = useRouter();
  const ITEMS_PER_PAGE = 10;
  const ROWS_PER_PAGE = [ITEMS_PER_PAGE, 25, 50].map(String);

  const DEWAN_TAG: Record<
    string,
    {
      variant: "default" | "primary" | "warning" | "success";
      className: string;
      label: string;
    }
  > = {
    "dewan-rakyat": {
      variant: "primary",
      className: "!text-body-xs font-normal text-[#2563EB]",
      label: t("enum:dewan-rakyat"),
    },
    "dewan-negara": {
      variant: "warning",
      className: "border-[#A1620733] !text-body-xs font-normal text-[#A16207]",
      label: t("enum:dewan-negara"),
    },
    "kamar-khas": {
      variant: "success",
      className: "border-[#15803D33] !text-body-xs font-normal text-[#15803D]",
      label: t("enum:kamar-khas"),
    },
    // Teal (#0F766E), dipilih Liza supaya berbeza daripada tiga tag dewan.
    // Sama seperti `data-catalogue/hansard/hansard.tsx`. `Tag` tiada variasi
    // teal, jadi `default` dipakai dan warnanya ditindih.
    //
    // Hex, bukan `teal-700`: preset `@govtechmy/myds-style` menggantikan palet
    // lalai Tailwind, jadi skala `teal` tiada dan kelas itu tidak menjana CSS.
    // Latar separa lut supaya serasi dengan mod gelap, dan teks dicerahkan
    // kepada teal-300 (#5EEAD4) pada mod gelap.
    "majlis-mengangkat-sumpah": {
      variant: "default",
      className:
        "border-[#0F766E33] bg-[#0F766E1A] !text-body-xs font-normal text-[#0F766E] dark:text-[#5EEAD4]",
      label: t("enum:majlis-mengangkat-sumpah"),
    },
  };

  // Tanpa kod 3, `dewanKey` jatuh kepada parameter URL `dewan` ("semua"), lalu
  // tag tidak keluar dan pautan menjadi `hansard/semua/...` yang tidak wujud
  const HOUSE_TO_DEWAN: Record<number, string> = {
    0: "dewan-rakyat",
    1: "dewan-negara",
    2: "kamar-khas",
    3: "majlis-mengangkat-sumpah",
  };

  /**
   * "Parlimen ke-15 / Penggal ke-5 / Mesyuarat Pertama".
   *
   * Sitting MMS tiada nombor mesyuarat (API menetapkannya `null`), dan
   * `mesyuarat_full` membina `$t(n, {"context": {{n}} })`, yang menjadi JSON
   * tidak sah bila `n` kosong lalu terpapar sebagai teks mentah. Segmen itu
   * ditinggalkan. `!= null` dan bukan semakan benar/palsu kerana `0` ialah
   * mesyuarat sah ("Khas").
   */
  const sittingLabel = (s: {
    term: number;
    session: number;
    meeting?: number | null;
  }) =>
    [
      t("parlimen", { ordinal: true, count: s.term }),
      t("penggal", { ordinal: true, count: s.session }),
      s.meeting != null
        ? t("mesyuarat_full", { ordinal: true, n: s.meeting })
        : null,
    ]
      .filter(Boolean)
      .join(" / ");

  if (variant === "compact") {
    const flatExcerpts = (excerpts ?? []) as FlatSitting[];
    const formattedName = name
      ?.toLowerCase()
      .replace(
        /\b(?:yang (?:amat )?berhormat|yang berbahagia|tan sri|toh puan|tun|tunku|tuanku|tengku|raja|ungku|engku|datuk(?:\s+paduka)?|dato(?:['’]|k)?|datin|paduka|seri|sri|sari|haji|hajah|hj|hjh|dr|prof(?:esor)?|ir|ts|puan|encik|cik|tuan|yb|yab|ybhg)\.?(?=\s|$)/g,
        ""
      )
      .replace(/\s+/g, " ")
      .trim()
      .replace(/\b\w/g, c => c.toUpperCase());

    return (
      <>
        <Section className="space-y-6 lg:space-y-8">
          <h2 className="header">{referenceHeading}</h2>
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {flatExcerpts.map((sitting, i) => {
              const dewanKey =
                HOUSE_TO_DEWAN[sitting.house] ?? (dewan as string);

              // MP (Member of Parliament) excerpt
              return (
                <li
                  key={`${sitting.date}-${sitting.house}-${sitting.index}-${i}`}
                  className="h-full"
                >
                  <div className="flex h-full items-center rounded-xl border border-otl-gray-200 p-4.5 shadow-card">
                    <Link
                      href={`hansard/${dewanKey}/${sitting.date}?q=${encodeURIComponent(formattedName ?? "")}#${sitting.index}`}
                      className="group flex gap-3 sm:gap-4.5"
                    >
                      <DateCard
                        date={sitting.date}
                        size="sm"
                        className="min-h-[72px] min-w-[60px]"
                      />

                      <div className="relative flex flex-col justify-center gap-2">
                        <p className="font-semibold sm:group-hover:underline">
                          {sittingLabel(sitting)}
                        </p>

                        {name && (
                          <p className="flex gap-1 text-body-xs font-light text-zinc-500 sm:text-body-sm">
                            {name
                              .toLowerCase()
                              .replace(/\b\w/g, c => c.toUpperCase())}
                          </p>
                        )}

                        {dewanKey && DEWAN_TAG[dewanKey] && (
                          <div>
                            <Tag
                              variant={DEWAN_TAG[dewanKey].variant}
                              className={DEWAN_TAG[dewanKey].className}
                              mode="pill"
                              size="small"
                            >
                              {DEWAN_TAG[dewanKey].label}
                            </Tag>
                          </div>
                        )}
                      </div>
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
            <div className="flex items-center gap-3">
              <span className="text-dim-500 whitespace-nowrap text-sm">
                {t("home:results_per_page")}
              </span>
              <Select
                multiple={false}
                variant="outline"
                size="medium"
                value={page_size ? String(page_size) : ROWS_PER_PAGE[0]}
                onValueChange={size => {
                  const url = setSearchParams(router.asPath, {
                    page: "1",
                    page_size: size,
                  });
                  router.push(url);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROWS_PER_PAGE.map(rows => (
                    <SelectItem key={rows} value={rows}>
                      {rows}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Paginator
              count={count}
              currentPage={page ? Number(page) : 1}
              onPageChange={page => {
                const url = setSearchParams(router.asPath, {
                  page: page.toString(),
                });
                router.push(url);
              }}
              limit={page_size ? Number(page_size) : ITEMS_PER_PAGE}
            />
          </div>
        </Section>
      </>
    );
  } else {
    const excerptsByDate = groupBy(excerpts as Excerpt[], "sitting.date");

    return (
      <>
        <Section className="space-y-6 lg:space-y-8">
          <h2 className="header">{referenceHeading}</h2>
          <ul className="flex flex-col divide-otl-gray-200 sm:divide-y">
            {Object.keys(excerptsByDate).map(date => {
              const excerpt = excerptsByDate[date];
              const sitting = excerpt[0].sitting;
              const dewanKey =
                HOUSE_TO_DEWAN[sitting.house ?? 0] ?? (dewan as string);
              return (
                <li
                  key={date}
                  className="flex flex-col gap-3 py-4.5 first:pt-0 sm:gap-6 sm:py-6 lg:flex-row"
                >
                  {/* Lebar tetap pada lg, bukan mengikut kandungan: dahulu lajur
                      ini hanya dihadkan `max-w-md`, jadi baris yang berlabel
                      "Mesyuarat Ketiga" lebar manakala baris MMS (tanpa label itu)
                      sempit, dan kotak petikan bermula pada kedudukan berbeza.
                      28rem sama dengan had lama, jadi baris yang sudah selebar itu
                      tidak berubah dan tiada baris baharu yang terpaksa bersambung. */}
                  <div className="top-16 flex shrink-0 items-center lg:sticky lg:h-24 lg:w-[28rem]">
                    <Link
                      href={`hansard/${dewanKey}/${sitting.date}?search=${encodeURIComponent(searchedKeyword)}`}
                      className="group flex items-center gap-3 sm:gap-4.5"
                    >
                      <DateCard date={date} size="sm" />

                      <div className="relative flex flex-col justify-center gap-0.5">
                        <p className="font-semibold sm:group-hover:underline">
                          {new Date(date).toLocaleDateString(i18n.language, {
                            year: "numeric",
                            month: "short",
                            day: "numeric",
                          })}
                          {`, ${new Date(date).toLocaleDateString(
                            i18n.language,
                            {
                              weekday: "long",
                            }
                          )}`}
                        </p>
                        <div>
                          {/* <Tag
                          size="medium"
                          variant="default"
                          mode="pill"
                          className="border-[#134960]/20 bg-[#134960]/10 text-[#134960]"
                          >
                            <DewanRakyatIcon className="size-5" />
                            {t("dewan_rakyat")}
                          </Tag>
                          <Tag
                            size="medium"
                            variant="default"
                            mode="pill"
                            className="border-[#66222A]/20 bg-[#66222A]/10 text-[#66222A]"
                          >
                          <DewanNegaraIcon className="size-5" />
                          {t("dewan_negara")}
                        </Tag> */}
                        </div>
                        <p className="flex gap-1 text-body-xs text-txt-black-700 sm:text-body-sm">
                          {sittingLabel(sitting)}
                        </p>
                        {dewanKey && DEWAN_TAG[dewanKey] && (
                          <div>
                            <Tag
                              variant={DEWAN_TAG[dewanKey].variant}
                              className={DEWAN_TAG[dewanKey].className}
                              mode="pill"
                              size="small"
                            >
                              {DEWAN_TAG[dewanKey].label}
                            </Tag>
                          </div>
                        )}
                      </div>
                    </Link>
                  </div>
                  <div className="flex max-h-fit w-full flex-col divide-y divide-otl-gray-200 rounded-xl border border-otl-gray-200 dark:divide-zinc-700 dark:border-zinc-700">
                    {excerpt
                      .sort((a, b) => a.index - b.index)
                      .map((excerpt, i) => (
                        <ExcerptList
                          key={i}
                          dewan={(dewan ?? "dewan-rakyat") as Dewan}
                          excerpt={excerpt}
                          keyword={searchedKeyword}
                          isExactMatch={isExactMatch}
                        />
                      ))}
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Paginator */}
          <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
            <div className="flex items-center gap-3">
              <span className="text-dim-500 whitespace-nowrap text-sm">
                {t("home:results_per_page")}
              </span>
              <Select
                multiple={false}
                variant="outline"
                size="medium"
                value={page_size ? String(page_size) : ROWS_PER_PAGE[0]}
                onValueChange={size => {
                  const url = setSearchParams(router.asPath, {
                    page: "1",
                    page_size: size,
                  });
                  router.push(url);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROWS_PER_PAGE.map(rows => (
                    <SelectItem key={rows} value={rows}>
                      {rows}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Paginator
              count={count}
              currentPage={page ? Number(page) : 1}
              onPageChange={page => {
                const url = setSearchParams(router.asPath, {
                  page: page.toString(),
                });
                router.push(url);
              }}
              limit={page_size ? Number(page_size) : ITEMS_PER_PAGE}
            />
          </div>
        </Section>
      </>
    );
  }
};

export default Excerpts;
