import {
  Drawer,
  DrawerContent,
  DrawerClose,
  DrawerHeader,
  DrawerTrigger,
  DrawerFooter,
} from "@components/Drawer";
import {
  Button,
  Daterange,
  Dropdown,
  Label,
  PartyFlag,
} from "@components/index";
import {
  Select,
  SelectContent,
  SelectHeader,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@components/MydsSelectFix/MydsSelectFix";
import { Tabs, TabsList, TabsTrigger } from "@components/Tabs";
import {
  ChevronDownIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
} from "@heroicons/react/20/solid";
import { useData } from "@hooks/useData";
import { useTranslation } from "@hooks/useTranslation";
import { PARTIES } from "@lib/options";
import { OptionType, RelatedSearch } from "@lib/types";
import { ParsedUrlQuery } from "querystring";
import {
  useEffect,
  useRef,
  useState,
  useMemo,
  Dispatch,
  SetStateAction,
  type SVGProps,
} from "react";
import { DateRange } from "react-day-picker";
import {
  AGES,
  ALL_AGES,
  ALL_ETHNICITIES,
  ALL_PARTIES,
  BOTH_GENDERS,
  KEYWORD_DEWANS,
  ETHNICITIES,
  GENDERS,
} from "../filter-options";
import { setSearchParams } from "@lib/utils";
import { routes } from "@lib/routes";
import { useRouter } from "next/router";
import { format } from "date-fns";
import { flushSync } from "react-dom";
import RelatedSearchChip from "./related-search-chip";

const MONTHS: Record<string, string[]> = {
  "ms-MY": [
    "Jan",
    "Feb",
    "Mac",
    "Apr",
    "Mei",
    "Jun",
    "Jul",
    "Ogos",
    "Sep",
    "Okt",
    "Nov",
    "Dis",
  ],
  "en-GB": [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ],
};

const formatDate = (dateStr: string, locale: string): string => {
  const [year, month, day] = dateStr.split("-").map(Number);
  const months = MONTHS[locale] ?? MONTHS["ms-MY"];
  return `${day} ${months[month - 1]} ${year}`;
};

const HeroChevronDown = ({ className }: SVGProps<SVGSVGElement>) => (
  <ChevronDownIcon className={className ?? "w-5"} />
);

type TakwimSession = { session: number; start_date: string; end_date: string };
type TakwimTerm = {
  term: number;
  start_date: string;
  end_date: string;
  sessions: TakwimSession[];
};

export type { TakwimSession, TakwimTerm };

const buildParlimenSessions = (
  takwim: TakwimTerm[] | null | undefined,
  t: (key: string, options?: object) => string,
  locale: string
): OptionType[] => {
  const terms = takwim ?? [];
  const startDate =
    terms.length > 0
      ? terms.reduce(
          (min, t) => (t.start_date < min ? t.start_date : min),
          terms[0].start_date
        )
      : "1959-09-11";
  const endDate =
    terms.length > 0
      ? terms.reduce(
          (max, t) => (t.end_date > max ? t.end_date : max),
          terms[0].end_date
        )
      : "2027-01-01";
  const SEMUA_OPTION: OptionType = {
    label: t("semua", { ns: "common" }),
    value: `${startDate}_${endDate}`,
  };

  return [
    SEMUA_OPTION,
    ...terms
      .slice()
      .reverse()
      .flatMap(term =>
        [...term.sessions].reverse().map(session => ({
          label: `${t("parlimen_full", { ns: "enum", n: term.term })} | ${t("penggal_full", { ns: "enum", n: session.session })}`,
          label2: `${formatDate(session.start_date, locale)} - ${formatDate(session.end_date, locale)}`,
          value: `${session.start_date}_${session.end_date}`,
        }))
      ),
  ];
};

/**
 * Keyword - Filter
 * @overview Status: In-development
 */

export interface KeywordFilterProps {
  onLoad: () => void;
  query: ParsedUrlQuery;
  keywordQuery: string;
  setKeywordQuery: Dispatch<SetStateAction<string>>;
  suggestion: string;
  setSuggestion: Dispatch<SetStateAction<string>>;
  dewan_counts?: Record<string, number>;
  takwim?: TakwimTerm[] | null;
  relatedSearch?: RelatedSearch | null;
}

const KeywordFilter = ({
  onLoad,
  query,
  keywordQuery,
  setKeywordQuery,
  suggestion,
  setSuggestion,
  dewan_counts,
  takwim,
  relatedSearch,
}: KeywordFilterProps) => {
  const { t, i18n } = useTranslation([
    "home",
    "common",
    "demografi",
    "party",
    "enum",
  ]);
  const PARLIMEN_SESSIONS = useMemo(
    () => buildParlimenSessions(takwim, t, i18n.language),
    [takwim, i18n.language]
  );
  const [open, setOpen] = useState<boolean>(false);
  const [isFocused, setIsFocused] = useState<boolean>(false);
  const [selectedSession, setSelectedSession] = useState<string>("");
  const [sessionSearch, setSessionSearch] = useState<string>("");
  const [sessionSearchMobile, setSessionSearchMobile] = useState<string>("");
  const inputRef = useRef<HTMLInputElement | null>(null);
  const sessionSearchRef = useRef<HTMLInputElement | null>(null);
  const sessionSearchMobileRef = useRef<HTMLInputElement | null>(null);

  const { dewan, tarikh_mula, tarikh_akhir, umur, etnik, parti, jantina } =
    query;

  const { data, setData } = useData({
    dewan: dewan ? String(dewan) : "semua",
    age: umur ? String(umur) : ALL_AGES,
    etnik: etnik ? String(etnik) : ALL_ETHNICITIES,
    party: parti ? String(parti) : ALL_PARTIES,
    gender: jantina ? String(jantina) : BOTH_GENDERS,
  });

  /**
   * Baca julat tarikh daripada parameter URL. Dikongsi antara semaian awal dan
   * effect penyelarasan di bawah supaya kedua-duanya tidak boleh terpisah.
   */
  const dateRangeFromQuery = (): DateRange | undefined =>
    tarikh_mula || tarikh_akhir
      ? {
          from: tarikh_mula ? new Date(tarikh_mula.toString()) : undefined,
          to: tarikh_akhir ? new Date(tarikh_akhir.toString()) : undefined,
        }
      : undefined;

  const [selectedDateRange, setSelectedDateRange] = useState<
    DateRange | undefined
  >(dateRangeFromQuery);

  /**
   * Selaraskan pemilih tarikh apabila `tarikh_mula` atau `tarikh_akhir` dalam
   * URL berubah tanpa komponen ini dimount semula.
   *
   * `useState` di atas hanya menyemai sekali, jadi tanpa effect ini chip tarikh
   * tertinggal menunjukkan julat lama. Ia kelihatan apabila klik bar graf
   * menetapkan julat baharu, dan juga pada butang Back atau Forward.
   */
  useEffect(() => {
    setSelectedDateRange(dateRangeFromQuery());
  }, [tarikh_mula, tarikh_akhir]);

  const DEWAN_OPTIONS: OptionType[] = KEYWORD_DEWANS.map((key: string) => ({
    // Ganti semua sengkang. `String.replace("-", "_")` hanya mengganti yang
    // pertama, jadi "majlis-mengangkat-sumpah" menjadi
    // "majlis_mengangkat-sumpah" dan i18n memaparkan kunci mentah.
    label: t(key.replace(/-/g, "_"), { ns: "common" }),
    value: key,
  }));

  const PARTY_OPTIONS: OptionType[] = [
    { label: t(ALL_PARTIES, { ns: "home" }), value: ALL_PARTIES },
  ].concat(
    PARTIES.map((key: string) => ({
      label: t(key, { ns: "party" }),
      value: key,
    }))
  );

  const AGE_OPTIONS: OptionType[] = [
    { label: t(ALL_AGES, { ns: "demografi" }), value: ALL_AGES },
  ].concat(
    AGES.map((key: string) => ({
      label: key + (key === "70" ? "+" : ""),
      value: key,
    }))
  );

  const GENDER_OPTIONS: OptionType[] = GENDERS.map((key: string) => ({
    label: t(key, { ns: "demografi" }),
    value: key,
  }));

  const ETNIK_OPTIONS: OptionType[] = ETHNICITIES.map((key: string) => ({
    label: t(key, { ns: "demografi" }),
    value: key,
  }));

  const router = useRouter();

  const { suggestedValue } = useMemo(() => {
    if (!suggestion || !keywordQuery)
      return { suggestedValue: "", currentWord: "" };

    const lastSpaceIndex = keywordQuery.lastIndexOf(" ");
    const currentWord = keywordQuery.substring(lastSpaceIndex + 1);

    if (
      currentWord.length > 0 &&
      suggestion.toLowerCase().startsWith(currentWord.toLowerCase()) &&
      suggestion.toLowerCase() !== currentWord.toLowerCase()
    ) {
      const prefix = keywordQuery.substring(0, lastSpaceIndex + 1);
      return { suggestedValue: prefix + suggestion, currentWord };
    }

    return { suggestedValue: "", currentWord };
  }, [suggestion, keywordQuery]);

  const filteredSessions = useMemo(() => {
    return PARLIMEN_SESSIONS.filter(s =>
      (s.label as string).toLowerCase().includes(sessionSearch.toLowerCase())
    );
  }, [sessionSearch, PARLIMEN_SESSIONS]);

  const filteredSessionsMobile = useMemo(() => {
    return PARLIMEN_SESSIONS.filter(s =>
      (s.label as string)
        .toLowerCase()
        .includes(sessionSearchMobile.toLowerCase())
    );
  }, [sessionSearchMobile, PARLIMEN_SESSIONS]);

  const formatDate = (date?: Date) => (!date ? "" : format(date, "yyyy-MM-dd"));

  const handleSearch = (params: Record<string, string | null>) => {
    onLoad();
    router.push(
      `${routes.CARI}${setSearchParams(router.asPath, {
        // Pilihan bar graf (tugasan E) menyempitkan senarai dokumen kepada satu
        // tempoh. Ia milik carian sebelum ini, jadi apa-apa carian atau
        // penapisan baharu mesti mengosongkannya. Tanpa ini senarai kekal
        // tersempit kepada tempoh lama sedangkan graf menunjukkan julat baharu,
        // dan pengguna tiada petunjuk mengapa.
        graf_mula: "",
        graf_akhir: "",
        ...params,
      })}`
    );
  };

  // Chip arrow: put the suggestion in the search box. No new search; the
  // results stay and the user presses Enter (or Cari) when ready
  const handleAcceptSuggestion = () => {
    if (!relatedSearch) return;
    setKeywordQuery(relatedSearch.corrected);
    inputRef.current && inputRef.current.focus();
  };

  // Chip x: search again for exactly what the user typed. `q` is already in
  // the URL, so only `tepat=1` is added and the page is reset. The server then
  // returns no suggestion, which is why the chip disappears
  const handleRejectSuggestion = () => {
    if (!relatedSearch) return;
    setKeywordQuery(relatedSearch.original);
    inputRef.current && inputRef.current.focus();
    handleSearch({ tepat: "1", page: "" });
  };

  const handleClear = () => {
    if (keywordQuery) {
      handleSearch({
        parti: "",
        umur: "",
        etnik: "",
        jantina: "",
        tarikh_akhir: "",
        tarikh_mula: "",
      });
    }
    setSelectedDateRange(undefined);
    setData("party", ALL_PARTIES);
    setData("age", ALL_AGES);
    setData("etnik", ALL_ETHNICITIES);
    setData("gender", BOTH_GENDERS);
    setSelectedSession("");
  };

  return (
    <>
      <div className="space-y-6 pb-6 sm:pt-6">
        {/* Dewan Selector: 5 tab ikut Figma. Tab MMS berlabel panjang, jadi
            benarkan scroll mendatar pada lebar desktop kecil daripada memotong
            atau membalut label. Pada mudah alih selector ini memang tersembunyi
            dan penapis drawer kekal digunakan seperti sebelum ini. */}
        <div className="mx-auto hidden w-fit max-w-full overflow-x-auto rounded-full border border-slate-200 bg-white p-1 dark:border-zinc-700 dark:bg-zinc-900 sm:block">
          <Tabs
            value={data.dewan}
            onValueChange={dewan => {
              setData("dewan", dewan);
              if (keywordQuery) handleSearch({ dewan });
            }}
            defaultValue="dewan-negara"
          >
            <TabsList className="w-max flex-nowrap">
              {DEWAN_OPTIONS.map(dewan => (
                <TabsTrigger
                  key={dewan.value}
                  value={dewan.value}
                  className="gap-1"
                >
                  {dewan.label}
                  {keywordQuery &&
                    dewan_counts?.[dewan.value] !== undefined && (
                      <span className="rounded-full bg-secondary px-1 text-xs text-white">
                        {dewan_counts[dewan.value]}
                      </span>
                    )}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>

        {/* Search Bar */}
        <div className="relative z-10 mx-auto w-full sm:w-[500px]">
          <div className="relative z-10 flex h-[50px] w-full select-none items-center gap-2.5 rounded-full border border-border bg-background py-3 pl-4.5 pr-1.5 hover:border-border-hover">
            <div className="relative flex-grow">
              <input
                readOnly
                tabIndex={-1}
                value={suggestedValue}
                className="pointer-events-none absolute inset-0 w-full truncate border-none bg-transparent text-gray-400 placeholder:text-transparent focus:outline-none focus:ring-0"
              />
              <input
                required
                spellCheck="false"
                type="text"
                value={keywordQuery}
                onChange={e => {
                  setKeywordQuery(e.target.value);
                }}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                onKeyDown={e => {
                  if (e.key === "Enter") {
                    handleSearch({
                      dewan: data.dewan,
                      q: keywordQuery,
                      tepat: "",
                      parti: data.party !== ALL_PARTIES ? data.party : "",
                      jantina: data.gender !== BOTH_GENDERS ? data.gender : "",
                      umur: data.age !== ALL_AGES ? data.age : "",
                      etnik: data.etnik !== ALL_ETHNICITIES ? data.etnik : "",
                      tarikh_mula: formatDate(selectedDateRange?.from),
                      tarikh_akhir: formatDate(selectedDateRange?.to),
                    });
                  } else if (
                    (e.key === "Tab" ||
                      (e.key === "ArrowRight" &&
                        e.currentTarget.selectionStart ===
                          keywordQuery.length)) &&
                    suggestion &&
                    (() => {
                      // Support multiple keyword suggestion if user has space
                      const lastSpaceIdx = keywordQuery.lastIndexOf(" ");
                      const currentWord =
                        lastSpaceIdx !== -1
                          ? keywordQuery.slice(lastSpaceIdx + 1)
                          : keywordQuery;
                      return (
                        suggestion
                          .toLowerCase()
                          .startsWith(currentWord.toLowerCase()) &&
                        suggestion.toLowerCase() !== currentWord.toLowerCase()
                      );
                    })()
                  ) {
                    e.preventDefault();
                    // Complete only the last word with suggestion
                    const lastSpaceIdx = keywordQuery.lastIndexOf(" ");
                    const prefix =
                      lastSpaceIdx !== -1
                        ? keywordQuery.slice(0, lastSpaceIdx + 1)
                        : "";
                    setKeywordQuery(prefix + suggestion);
                    setSuggestion("");
                  }
                }}
                placeholder={t("search_keyword")}
                className="relative w-full truncate border-none bg-transparent focus:outline-none focus:ring-0"
                ref={inputRef}
              />
            </div>
            {keywordQuery && (
              <Button
                variant="ghost"
                className="group flex justify-center rounded-full p-0 sm:-mx-1.5 sm:h-8 sm:w-8"
                onClick={() => {
                  setKeywordQuery("");
                  inputRef.current && inputRef.current.focus();
                }}
              >
                <XMarkIcon className="h-5 w-5 text-zinc-500 group-hover:text-foreground" />
              </Button>
            )}
            <Button
              variant="primary"
              className="size-9 justify-center rounded-full max-sm:p-1.5 sm:w-fit"
              disabled={!keywordQuery}
              onClick={() => {
                handleSearch({
                  dewan: data.dewan,
                  q: keywordQuery,
                  tepat: "",
                  parti: data.party !== ALL_PARTIES ? data.party : "",
                  jantina: data.gender !== BOTH_GENDERS ? data.gender : "",
                  umur: data.age !== ALL_AGES ? data.age : "",
                  etnik: data.etnik !== ALL_ETHNICITIES ? data.etnik : "",
                  tarikh_mula: formatDate(selectedDateRange?.from),
                  tarikh_akhir: formatDate(selectedDateRange?.to),
                });
              }}
            >
              <MagnifyingGlassIcon className="size-5 text-white" />
              <span className="hidden sm:block">
                {t("placeholder.search", { ns: "common" })}
              </span>
            </Button>
          </div>
          {isFocused && !keywordQuery && (
            <div className="shadow-md absolute left-0 right-0 top-[22px] z-0 rounded-b-xl border border-t-0 border-otl-gray-200 bg-background px-4 py-3">
              <div className="flex flex-col gap-2">
                <p className="pt-8 font-body text-body-sm font-[550] text-txt-black-700">
                  {t("search_tips")}
                </p>
                <div className="flex flex-col gap-1.5 text-body-sm text-txt-black-500">
                  <p className="">
                    {t("search_tip_keyword")} <b>minyak</b>
                  </p>
                  <p className="">
                    {t("search_tip_exact")} <b>"minyak subsidi"</b>
                  </p>
                  <p className="">
                    {t("search_tip_mp")} <b>minyak subsidi:Ali</b>
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Related search chip */}
        {relatedSearch && (
          <div className="flex justify-center">
            <RelatedSearchChip
              relatedSearch={relatedSearch}
              onAccept={handleAcceptSuggestion}
              onReject={handleRejectSuggestion}
            />
          </div>
        )}
      </div>

      {/* Desktop Bar */}
      <div className="hidden flex-wrap justify-center gap-2 sm:flex">
        <Select
          size="small"
          variant="outline"
          value={selectedSession}
          onValueChange={(value: string) => {
            setSelectedSession(value);
            setSessionSearch("");
            const [from, to] = value.split("_");
            setSelectedDateRange({ from: new Date(from), to: new Date(to) });
            if (keywordQuery) {
              handleSearch({ tarikh_mula: from, tarikh_akhir: to });
            }
          }}
        >
          <SelectTrigger className="border-border text-foreground hover:border-border-hover focus:border-blue-600 focus:ring-2">
            <span className="text-sm font-medium text-foreground">
              {t("parliament_calendar", { ns: "demografi" }) + ":"}
            </span>
            <SelectValue
              placeholder={
                <span className="font-medium text-blue-600 dark:text-primary-dark">
                  {t("semua", { ns: "common" })}
                </span>
              }
              icon={HeroChevronDown}
            >
              {(val: string | string[]) =>
                val && !Array.isArray(val) && val !== "" ? (
                  <span className="text-blue-600 dark:text-primary-dark">
                    {PARLIMEN_SESSIONS.find(s => s.value === val)?.label}
                  </span>
                ) : (
                  <span className="text-blue-600 dark:text-primary-dark">
                    {t("semua", { ns: "common" })}
                  </span>
                )
              }
            </SelectValue>
          </SelectTrigger>
          <SelectContent className="select-item-black">
            <SelectHeader>
              <div
                className="relative"
                onMouseDown={e => {
                  e.stopPropagation();
                }}
                onClick={e => {
                  e.stopPropagation();
                }}
              >
                <input
                  ref={sessionSearchRef}
                  autoFocus
                  value={sessionSearch}
                  onChange={e => {
                    const cursorPosition = e.target.selectionStart;
                    flushSync(() => {
                      setSessionSearch(e.target.value);
                    });
                    // Restore focus and cursor position immediately after state update
                    if (sessionSearchRef.current) {
                      sessionSearchRef.current.focus();
                      if (cursorPosition !== null) {
                        sessionSearchRef.current.setSelectionRange(
                          cursorPosition,
                          cursorPosition
                        );
                      }
                    }
                  }}
                  onKeyDown={e => {
                    e.stopPropagation();
                  }}
                  placeholder={t("placeholder.search_session", {
                    ns: "common",
                  })}
                  className="w-full rounded border border-zinc-200 py-1.5 pl-2 pr-7 text-xs outline-none focus:border-blue-600 focus:ring-0 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
                <MagnifyingGlassIcon className="absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              </div>
            </SelectHeader>
            {filteredSessions.map(session => (
              <SelectItem key={session.value} value={session.value}>
                <span className="flex flex-col">
                  <span>{session.label}</span>
                  {session.label2 && (
                    <span className="text-xs text-zinc-400">
                      {session.label2}
                    </span>
                  )}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Daterange
          className="text-blue-600"
          placeholder={t("semua", { ns: "common" })}
          label={t("date", { ns: "home" })}
          selected={selectedDateRange}
          onChange={dateRange => {
            setSelectedDateRange(dateRange);
            if (keywordQuery && dateRange && dateRange.from && dateRange.to)
              handleSearch({
                tarikh_mula: formatDate(dateRange.from),
                tarikh_akhir: formatDate(dateRange.to),
              });
          }}
        />

        {/* <Dropdown
          sublabel={t("party", { ns: "common" })}
          className="text-blue-600 dark:text-primary-dark"
          width="w-fit"
          enableFlag
          flag={party => {
            if (party === ALL_PARTIES) return <></>;
            else return <PartyFlag party={party} children={() => true} />;
          }}
          options={PARTY_OPTIONS}
          selected={PARTY_OPTIONS.find(e => e.value === data.party)}
          onChange={e => {
            setData("party", e.value);
            if (keywordQuery)
              handleSearch({
                parti: e.value !== ALL_PARTIES ? e.value : "",
              });
          }}
        /> */}
        <Dropdown
          sublabel={t("gender", { ns: "demografi" })}
          className="text-blue-600 dark:text-primary-dark"
          width="w-fit"
          options={GENDER_OPTIONS}
          selected={GENDER_OPTIONS.find(e => e.value === data.gender)}
          onChange={e => {
            setData("gender", e.value);
            if (keywordQuery)
              handleSearch({
                jantina: e.value !== BOTH_GENDERS ? e.value : "",
              });
          }}
        />
        {/* Temporary disabled age filter */}
        {/* <Dropdown
          sublabel={t("age_group", { ns: "demografi" })}
          className="text-blue-600 dark:text-primary-dark"
          width="w-fit"
          showDisclaimer
          options={AGE_OPTIONS}
          selected={AGE_OPTIONS.find(e => e.value === data.age)}
          onChange={e => {
            setData("age", e.value);
            if (keywordQuery)
              handleSearch({
                umur: e.value !== ALL_AGES ? e.value : "",
              });
          }}
        /> */}
        {/* <Dropdown
          sublabel={t("ethnicity", { ns: "demografi" })}
          className="text-blue-600 dark:text-primary-dark"
          width="w-fit"
          options={ETNIK_OPTIONS}
          selected={ETNIK_OPTIONS.find(e => e.value === data.etnik)}
          onChange={e => {
            setData("etnik", e.value);
            if (keywordQuery)
              handleSearch({
                etnik: e.value !== ALL_ETHNICITIES ? e.value : "",
              });
          }}
        /> */}
        {(selectedDateRange ||
          data.party !== ALL_PARTIES ||
          data.gender !== BOTH_GENDERS ||
          data.age !== ALL_AGES ||
          data.etnik !== ALL_ETHNICITIES) && (
          <Button
            variant="ghost"
            className="w-fit justify-center"
            onClick={handleClear}
          >
            <XMarkIcon className="h-4.5 w-4.5" />
            {t("clear", { ns: "common" })}
          </Button>
        )}
      </div>

      {/* Mobile Drawer */}
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerTrigger asChild>
          <Button
            variant="outline"
            className="ml-auto shadow-button sm:hidden"
            onClick={() => setOpen(true)}
          >
            <span>{t("filters", { ns: "common" })}</span>
            <ChevronDownIcon className="-mx-[5px] h-5 w-5" />
          </Button>
        </DrawerTrigger>
        <DrawerContent>
          <DrawerHeader className="flex justify-between border-b border-slate-200 dark:border-zinc-700">
            <span className="font-semibold text-foreground">
              {t("filters", { ns: "common" }) + ":"}
            </span>
            <DrawerClose>
              <XMarkIcon className="h-6 w-6 text-zinc-500" />
            </DrawerClose>
          </DrawerHeader>
          <div className="flex flex-col divide-y divide-border bg-background px-4">
            <div className="space-y-1 py-3">
              <Label
                label={t("parliament_calendar", { ns: "demografi" }) + ":"}
              />
              <Select
                size="small"
                variant="outline"
                value={selectedSession}
                onValueChange={(value: string) => {
                  setSelectedSession(value);
                  setSessionSearchMobile("");
                  const [from, to] = value.split("_");
                  setSelectedDateRange({
                    from: new Date(from),
                    to: new Date(to),
                  });
                }}
              >
                <SelectTrigger className="w-full justify-between text-foreground">
                  <SelectValue
                    placeholder={t("semua", { ns: "common" })}
                    icon={HeroChevronDown}
                  >
                    {(val: string | string[]) =>
                      val && !Array.isArray(val) && val !== ""
                        ? PARLIMEN_SESSIONS.find(s => s.value === val)?.label
                        : t("semua", { ns: "common" })
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent className="select-item-black">
                  <SelectHeader>
                    <div
                      className="relative"
                      onMouseDown={e => e.stopPropagation()}
                      onClick={e => e.stopPropagation()}
                    >
                      <input
                        ref={sessionSearchMobileRef}
                        autoFocus
                        value={sessionSearchMobile}
                        onChange={e => {
                          const cursorPosition = e.target.selectionStart;
                          flushSync(() => {
                            setSessionSearchMobile(e.target.value);
                          });
                          if (sessionSearchMobileRef.current) {
                            sessionSearchMobileRef.current.focus();
                            if (cursorPosition !== null) {
                              sessionSearchMobileRef.current.setSelectionRange(
                                cursorPosition,
                                cursorPosition
                              );
                            }
                          }
                        }}
                        onKeyDown={e => e.stopPropagation()}
                        placeholder={t("placeholder.search_session", {
                          ns: "common",
                        })}
                        className="w-full rounded border border-zinc-200 py-1.5 pl-2 pr-7 text-xs outline-none focus:border-blue-600 focus:ring-0 dark:border-zinc-700 dark:bg-zinc-800"
                      />
                      <MagnifyingGlassIcon className="absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                    </div>
                  </SelectHeader>
                  {filteredSessionsMobile.map(session => (
                    <SelectItem key={session.value} value={session.value}>
                      <span className="flex flex-col">
                        <span>{session.label}</span>
                        {session.label2 && (
                          <span className="text-xs text-zinc-400">
                            {session.label2}
                          </span>
                        )}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1 py-3">
              <Label label={t("dewan", { ns: "home" }) + ":"} />
              <Dropdown
                width="w-full"
                options={DEWAN_OPTIONS}
                selected={DEWAN_OPTIONS.find(e => e.value === data.dewan)}
                onChange={e => setData("dewan", e.value)}
              />
            </div>

            <div className="space-y-1 py-3">
              <Label label={t("date") + ":"} />
              <Daterange
                className="w-full"
                numberOfMonths={1}
                placeholder={t("semua", { ns: "common" })}
                selected={selectedDateRange}
                onChange={dateRange => {
                  setSelectedDateRange(dateRange);
                  setSelectedSession("");
                }}
              />
            </div>

            <div className="grid grid-cols-2 gap-x-3 py-3">
              <div className="space-y-1">
                <Label label={t("age", { ns: "demografi" }) + ":"} />
                <Dropdown
                  width="w-full"
                  anchor="left bottom-10"
                  showDisclaimer
                  options={AGE_OPTIONS}
                  selected={AGE_OPTIONS.find(e => e.value === data.age)}
                  onChange={e => setData("age", e.value)}
                />
              </div>

              <div className="space-y-1">
                <Label label={t("gender", { ns: "demografi" }) + ":"} />
                <Dropdown
                  width="w-full"
                  options={GENDER_OPTIONS}
                  selected={GENDER_OPTIONS.find(e => e.value === data.gender)}
                  onChange={e => setData("gender", e.value)}
                />
              </div>
            </div>
          </div>

          <DrawerFooter>
            <Button
              variant="primary"
              className="w-full justify-center shadow-button"
              onClick={() => {
                setOpen(false);
                onLoad();
                handleSearch({
                  dewan: data.dewan,
                  parti: data.party !== ALL_PARTIES ? data.party : "",
                  jantina: data.gender !== BOTH_GENDERS ? data.gender : "",
                  umur: data.age !== ALL_AGES ? data.age : "",
                  etnik: data.etnik !== ALL_ETHNICITIES ? data.etnik : "",
                  tarikh_mula: formatDate(selectedDateRange?.from),
                  tarikh_akhir: formatDate(selectedDateRange?.to),
                });
              }}
            >
              {t("filter", { ns: "common" })}
            </Button>
            <Button
              variant="ghost"
              className="w-full justify-center text-foreground"
              onClick={() => {
                handleClear();
                setOpen(false);
              }}
            >
              {t("clear_all", { ns: "common" })}
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </>
  );
};

export default KeywordFilter;
