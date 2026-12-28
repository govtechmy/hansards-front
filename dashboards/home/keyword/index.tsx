import { Container, Section, Skeleton, Slider } from "@components/index";
import {
  FaceFrownIcon,
  MagnifyingGlassIcon,
} from "@heroicons/react/24/outline";
import { useSlice } from "@hooks/useSlice";
import { useTranslation } from "@hooks/useTranslation";
import { COLOR } from "@lib/constants";
import { SliderProvider } from "@lib/contexts/slider";
import { cn } from "@lib/helpers";
import { capitalize, setSearchParams } from "@lib/utils";
import { routes } from "@lib/routes";
import { barPeriod, isMonthlySeries } from "@lib/bar-period";
import { format } from "date-fns";
import { useTheme } from "next-themes";
import dynamic from "next/dynamic";
import { useRouter } from "next/router";
import { ParsedUrlQuery } from "querystring";
import { useEffect, useMemo, useRef, useState } from "react";
import KeywordFilter, { TakwimTerm } from "./keyword-filter";
import Excerpts, { ExcerptsProps } from "../excerpts";
import { RelatedSearch, Speaker } from "@lib/types";
import { get } from "@lib/api";
import {
  Callout,
  CalloutContent,
  CalloutTitle,
} from "@govtechmy/myds-react/callout";

/**
 * Keyword
 * @overview Status: In-development
 */

const BarMeter = dynamic(() => import("@charts/bar-meter"), {
  loading: () => <Skeleton height="h-[350px]" />,
  ssr: false,
});
const BubbleCloud = dynamic(() => import("@charts/bubble-cloud"), {
  loading: () => <Skeleton height="h-[350px] sm:h-[700px]" />,
  ssr: false,
});
const Timeseries = dynamic(() => import("@charts/timeseries"), {
  loading: () => <Skeleton height="h-[400px]" width="w-auto" />,
  ssr: false,
});

export interface KeywordProps extends ExcerptsProps {
  query: ParsedUrlQuery;
  dewan_counts: Record<string, number>;
  speakers: Array<Speaker>;
  timeseries: { date: Array<number | string>; freq: number[] };
  top_speakers?: Array<Record<string, number>>;
  top_word_freq?: Record<string, number>;
  takwim?: TakwimTerm[] | null;
  relatedSearch?: RelatedSearch | null;
}

const Keyword = ({
  count,
  dewan_counts,
  excerpts,
  query,
  speakers,
  timeseries,
  top_speakers,
  top_word_freq,
  takwim,
  relatedSearch,
}: KeywordProps) => {
  const { t } = useTranslation(["home", "demografi", "party"]);
  const router = useRouter();
  const ref = useRef<HTMLDivElement | null>(null);
  // `resolvedTheme`, bukan `theme`: `theme` bernilai "system" sehingga pengguna
  // menyentuh toggle, dan `pages/_app.tsx` tidak menetapkan `defaultTheme`.
  // Membandingkan `theme === "light"` akan memberi warna mod gelap pada
  // paparan cerah untuk setiap kunjungan pertama. `charts/timeseries.tsx` dan
  // toggle tema kedua-duanya sudah memakai `resolvedTheme`.
  const { resolvedTheme } = useTheme();

  const { q, dewan, tarikh_mula, tarikh_akhir, graf_mula } = query;
  const keyword = q ? String(q) : undefined;
  // The word that is really searched: the backend's correction when there is
  // one, otherwise what the user typed. `keyword` stays the typed word because
  // the search box must keep showing it (see `keywordQuery` below).
  const usedKeyword = relatedSearch?.corrected ?? keyword;
  // Check if the keyword is an exact match (enclosed in double quotes)
  const isExactMatch = typeof q === "string" && /^\".+\"$/.test(q.trim());
  const [keywordQuery, setKeywordQuery] = useState(keyword ?? "");
  const [suggestion, setSuggestion] = useState<string>("");

  const house = dewan ? String(dewan) : "";
  const [loading, setLoading] = useState<boolean>(false);
  const [range, setRange] = useState<number[]>([0, timeseries.date.length - 1]);
  const { coordinate } = useSlice(timeseries, range as [number, number]);

  const chartEmpty = coordinate.freq.length === 0;
  // Paksi carta dan slider ikut bentuk data sebenar, bukan `diff`: tanpa
  // tarikh dalam URL `diff` ialah 0 walaupun backend menghantar bar bulanan
  const monthly = isMonthlySeries(timeseries.date);

  /**
   * Bar yang sedang dipilih, dibaca daripada URL dan **bukan** daripada state
   * React. Klik bar menjalankan `router.push`, jadi komponen ini dimount
   * semula dan apa-apa state tempatan akan hilang. Membaca `graf_mula`
   * bermakna highlight kekal betul selepas refresh, selepas Back dan Forward,
   * dan pada pautan yang dikongsi.
   */
  const selectedDate = typeof graf_mula === "string" ? graf_mula : undefined;

  /**
   * Bila bar diklik hanya **warna dan lebar border** berubah
   *
   * Bar terpilih memakai warna yang berbeza.
   *
   * Padanan memakai `barPeriod` yang sama seperti `handleBarClick`, jadi label
   * bulanan (`"2024-03"`) dan harian (`"2024-03-15"`) kedua-duanya sepadan
   * dengan `graf_mula` yang berbentuk `"yyyy-MM-dd"`.
   */
  const barStyle = useMemo(() => {
    // SEMENTARA: kedua-dua mod cerah dan gelap memakai palet emas, dengan bar
    // terpilih turquoise. Palet biru dan ungu dikekalkan di bawah untuk
    // dipulihkan kemudian.

    // warna bar biru yg asal di prod skrg, klu nak on balik color ni blh uncomment 4 baris ni
    // dan masukkan semula `resolvedTheme` ke dalam senarai
    // dependency `useMemo` di hujung blok ini.
    // const light = resolvedTheme === "light";
    // const fill = light ? COLOR.PRIMARY_H : COLOR.SECONDARY_H;
    // const border = light ? COLOR.PRIMARY : COLOR.SECONDARY;
    // const selected = light ? COLOR.PURPLE : COLOR.TURQUOISE;

    //klu nak kembali kepada warna biru blh buang 3 baris ini atau komen
    const fill = COLOR.SECONDARY_H;
    const border = COLOR.SECONDARY;
    const selected = COLOR.TURQUOISE;

    // Tiada pilihan, atau carta memaparkan bar dummy: satu nilai mencukupi.
    // Array per-titik di sini akan tidak sepadan panjang dengan `dummyFreq`.
    if (!selectedDate || chartEmpty)
      return {
        backgroundColor: fill,
        borderColor: border,
        borderWidth: 1.5,
      };

    const isSelected = (label: unknown) => {
      const period = barPeriod(label);
      return !!period && format(period.from, "yyyy-MM-dd") === selectedDate;
    };

    return {
      backgroundColor: coordinate.date.map((d: unknown) =>
        isSelected(d) ? selected : fill
      ),
      borderColor: coordinate.date.map((d: unknown) =>
        isSelected(d) ? selected : border
      ),
      borderWidth: coordinate.date.map((d: unknown) =>
        isSelected(d) ? 3 : 1.5
      ),
    };
    // `resolvedTheme` tiada di sini kerana warna di atas tidak lagi bergantung
    // pada tema. Masukkan semula apabila palet biru dan ungu dipulihkan.
  }, [chartEmpty, coordinate.date, selectedDate]);

  /**
   * Selepas klik bar, bawa pengguna ke senarai dokumen yang baru disempitkan.
   * Klik itu satu navigasi SSR, jadi effect ini berjalan pada render selepas
   * tarikh baharu tiba, bukan serentak dengan klik.
   *
   * Ia turut berjalan pada pautan yang dikongsi yang sudah mengandungi
   * `graf_mula`, dan itu memang dikehendaki: URL sedemikian bermaksud "tunjuk
   * dokumen bagi tempoh ini".
   */
  const resultsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!selectedDate) return;
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    resultsRef.current?.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "start",
    });
  }, [selectedDate]);

  const dummyFreq = useMemo(
    () => Array.from({ length: 365 }, () => Math.random() * 25 + 25),
    []
  );

  /**
   * Klik bar akan menjadiakan rekodkan yang dipaparkan hanya rekod yang related
   * dengan tarikh pada bar sahaja (tapi data masih dlm julat carian sebelumnya).
   * Lain output tidak akan berubah melainkan rekod yang dipaparkan dan bar graf
   * di klik akan diwarnakan untuk menandakan bar itu yg diklik.
   *
   * Penapis asal tidak akan disentuh.
   *
   *
   * Tempoh bar dibaca daripada label itu sendiri (`barPeriod` dalam
   * `lib/bar-period.ts`). API sebenar (hansard-mod-api) menghantar label
   * sebagai rentetan, `"yyyy-MM"` untuk bar bulanan dan `"yyyy-MM-dd"` untuk
   * bar harian.
   *
   * Pengiraan memakai waktu tempatan dengan sengaja. Carta memuat
   * `chartjs-adapter-date-fns` tanpa opsyen zon waktu, jadi ia memaparkan label
   * dalam waktu tempatan. Mengira dalam UTC akan membuatkan senarai tidak
   * sepadan dengan label yang pengguna klik.
   */
  const handleBarClick = (label: string | number) => {
    const period = barPeriod(label);
    if (!period) return;
    const { from, to } = period;

    setLoading(true);
    router.push(
      `${routes.CARI}${setSearchParams(router.asPath, {
        graf_mula: format(from, "yyyy-MM-dd"),
        graf_akhir: format(to, "yyyy-MM-dd"),
        page: "",
      })}`
    );
  };

  /**
   * Klik bubble perkataan di dalam bubble akan dicari, dengan mengekalkan semua tapisan semasa
   * (dewan, tarikh, umur, parti dan lain-lain) kerana `setSearchParams`
   * menggabungkan ke dalam URL sedia ada dan hanya menukar keyword yang diberi.
   *
   * `tepat` dikosongkan: bubble ialah satu perkataan, jadi
   * mod Carian adalah carian Tepat akan menghasilkan carian frasa tepat yang
   * pengguna minta.
   *
   * `graf_mula` dan `graf_akhir` juga dikosongkan, atas sebab yang sama
   * seperti `handleSearch` dalam `keyword-filter.tsx`: pilihan bar graf milik
   * carian sebelum ini.
   *
   * `page` dikosongkan supaya carian baharu bermula di halaman pertama.

   * `keywordQuery` ditetapkan terus di sini, walaupun effect penyelarasan di
   * bawah akan menetapkannya juga apabila `q` tiba. Ini bukan pertindihan yang
   * sia-sia: `getServerSideProps` perlu satu pusingan ke pelayan, jadi tanpa
   * baris ini kotak kekal menunjukkan kata kunci lama sepanjang tempoh menunggu.
   * Effect itu menguruskan Back dan Forward; baris ini memberi maklum balas
   * serta-merta pada klik.
   */

  const handleBubbleSearch = (word: string) => {
    setLoading(true);
    setKeywordQuery(word);
    router.push(
      `${routes.CARI}${setSearchParams(router.asPath, {
        q: word,
        tepat: "",
        graf_mula: "",
        graf_akhir: "",
        page: "",
      })}`
    );
  };

  const getAutocomplete = async (query: string) => {
    try {
      const response = await get("/api/autocomplete", { q: query }, "app");
      const data = response.data;

      // Check if the API returned a server error flag
      if (data?.error && data?.errorType === "server_error") {
        await router.push(router.locale === "en-GB" ? "/en-GB/500" : "/500");
        return null;
      }

      return data;
    } catch (error) {
      console.error("Error fetching autocomplete:", JSON.stringify(error));
      return { suggestions: [], query };
    }
  };

  const barmeter_data = useMemo(() => {
    if (!top_speakers) return [];

    return top_speakers
      .map(s => {
        const id = Object.keys(s)[0];
        const speaker = speakers.find(e => String(e.new_author_id) === id);

        if (!speaker?.name) return null;

        const rawValue = Number(s[id]);
        const safeValue = Number.isFinite(rawValue) ? rawValue : 0;

        return {
          x: speaker.name,
          y: safeValue,
        };
      })
      .filter((item): item is { x: string; y: number } => item !== null);
  }, [top_speakers, speakers]);

  useEffect(() => {
    setLoading(false);
    setRange([0, timeseries.date.length - 1]);
    // A selected graph period has its own scroll target below the chart.
    // Do not move back to the chart after the filtered results arrive.
    if (!selectedDate && keyword && ref.current) {
      ref.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [keyword, selectedDate, timeseries]);

  /**
   * `useState` hanya menetapkan nilai awal `keywordQuery` sekali sahaja.
   * Jadi, apabila keyword dalam URL berubah (contohnya pengguna tekan Back/Forward),
   * `keywordQuery` tidak berubah secara automatik.
   *
   * Gunakan `useEffect` untuk mengemas kini `keywordQuery` supaya kotak carian
   * sentiasa memaparkan keyword terkini daripada URL.
   * Effect hanya berjalan apabila `keyword` berubah.
   */
  useEffect(() => {
    setKeywordQuery(keyword ?? "");
  }, [keyword]);

  useEffect(() => {
    if (!keywordQuery) {
      setSuggestion("");
      return;
    }

    const fetchSuggestion = async () => {
      try {
        const result = await getAutocomplete(keywordQuery);

        // If result is undefined, it means we redirected to 500 page
        if (!result) return;

        setSuggestion(result.suggestions?.[0] ?? "");
      } catch (error) {
        console.error("Error fetching autocomplete:", JSON.stringify(error));
        setSuggestion("");
      }
    };

    const debounceTimeout = setTimeout(fetchSuggestion, 200);

    return () => clearTimeout(debounceTimeout);
  }, [keywordQuery]);

  return (
    <Container className="divide-y divide-border">
      <Section>
        {/* Search for any keywords or phrases! */}
        <h2 className="header text-center">{t("search_keywords")}</h2>

        <KeywordFilter
          onLoad={() => setLoading(true)}
          query={query}
          keywordQuery={keywordQuery}
          setKeywordQuery={setKeywordQuery}
          suggestion={suggestion}
          setSuggestion={setSuggestion}
          dewan_counts={dewan_counts}
          takwim={takwim}
          relatedSearch={relatedSearch}
        />

        {/* Time-series of "keyword" in Parliament */}
        <div className="relative mt-6 w-full" ref={ref}>
          <h3 className="title mb-3 block leading-7">
            {keyword &&
              house !== "semua" &&
              t("timeseries_title", {
                keyword: usedKeyword,
                house: t(house.replace("-", "_"), { ns: "common" }),
              })}

            {house === "semua" &&
              t("all_timeseries_title", {
                keyword: usedKeyword,
                house: t(house.replace("-", "_"), { ns: "common" }),
              })}
          </h3>
          <SliderProvider>
            {play => (
              <div className="relative">
                <Timeseries
                  className={cn(
                    !loading && chartEmpty && "opacity-10",
                    "h-[250px]"
                  )}
                  isLoading={loading}
                  enableAnimation={!play}
                  // Bila tiada hasil, carta memaparkan `dummyFreq` rawak pada
                  // kelegapan rendah di bawah lapisan "tiada hasil". Bar itu
                  // palsu, jadi jangan sesekali jadikan ia boleh diklik, sama
                  // seperti serlahan bar terpilih yang juga menjaga `chartEmpty`.
                  onClick={chartEmpty ? undefined : handleBarClick}
                  interval={monthly ? "month" : "day"}
                  data={{
                    labels: coordinate.date,
                    datasets: [
                      {
                        type: "bar",
                        data: chartEmpty ? dummyFreq : coordinate.freq,
                        label: usedKeyword,
                        backgroundColor: barStyle.backgroundColor,
                        borderColor: barStyle.borderColor,
                        borderWidth: barStyle.borderWidth,
                      },
                    ],
                  }}
                />
                <Slider
                  className={cn(chartEmpty && "opacity-10", "pt-8")}
                  type="range"
                  period={monthly ? "month" : "day"}
                  value={range}
                  data={timeseries.date}
                  onChange={e => setRange(e)}
                />
                {!loading && chartEmpty && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="flex items-center gap-2 rounded-md bg-border px-3 py-1.5">
                      {usedKeyword ? (
                        <>
                          <FaceFrownIcon className="size-6" />
                          {t("placeholder.no_results", { ns: "common" })}
                        </>
                      ) : (
                        <>
                          <MagnifyingGlassIcon className="size-6" />
                          {t("start_search")}
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </SliderProvider>
        </div>
      </Section>

      {/*
        Scroll target sengaja di jadikan 0 supaya bahagian pada
        halaman yang akan dituju secara
        automatik apabila pengguna klik pada bar dalam graf.
        Klik bar graf, halaman akan terus membawa pengguna ke bahagian
        keputusan carian, bukan sekadar kekal melihat graf.
      */}
      <div ref={resultsRef} className="scroll-mt-20" />

      {/* Klik bar bernilai 0: papar tiada hasil untuk tempoh itu */}
      {count === 0 && selectedDate && !chartEmpty && (
        <div className="flex justify-center py-8 lg:py-12">
          <div className="flex items-center gap-2 rounded-md bg-border px-3 py-1.5">
            <FaceFrownIcon className="size-6" />
            {t("placeholder.no_results", { ns: "common" })}
          </div>
        </div>
      )}

      {count > 0 && (
        <>
          {/* Excerpts document based on the keyword */}
          <Excerpts
            count={count}
            excerpts={excerpts}
            query={query}
            isExactMatch={isExactMatch}
            keyword={usedKeyword}
          />
          {/* Words related to {{ keyword }} */}
          {top_word_freq && (
            <section className="space-y-6 py-8 lg:space-y-8 lg:py-12">
              <h3 className="header text-center">
                {t("words_related", { keyword: `"${usedKeyword}"` })}
              </h3>

              <Callout variant="info" className="p-4">
                <CalloutTitle>{t("disclaimer_title")}</CalloutTitle>
                <CalloutContent className="mr-2 pb-2">
                  {t("disclaimer_bubble")}
                </CalloutContent>
              </Callout>

              <BubbleCloud
                className="h-[350px] w-full sm:h-[700px]"
                data={Object.entries(top_word_freq).map(([word, freq]) => ({
                  id: word,
                  value: freq,
                }))}
                onBubbleClick={handleBubbleSearch}
              />
            </section>
          )}
          {/* "{{ keyword }}": Most spoken by */}
          {top_speakers && (
            <section className="space-y-6 py-8 lg:space-y-8 lg:py-12">
              <h3 className="header text-center">
                {t("most_spoken_by", {
                  keyword: `"${capitalize(String(usedKeyword))}"`,
                })}
              </h3>

              <BarMeter
                className="mx-auto max-w-screen-sm"
                layout="horizontal"
                data={barmeter_data}
                relative
                precision={0}
              />
            </section>
          )}
        </>
      )}
    </Container>
  );
};

export default Keyword;
