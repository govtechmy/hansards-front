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
import { barPeriod, isMonthlySeries } from "@lib/bar-period";
import { routes } from "@lib/routes";
import { setSearchParams } from "@lib/utils";
import { useTheme } from "next-themes";
import dynamic from "next/dynamic";
import { useRouter } from "next/router";
import { useEffect, useMemo, useRef, useState } from "react";
import MPFilter, { TakwimTerm } from "./mp-filter";
import { format } from "date-fns";
import { ParsedUrlQuery } from "querystring";
// import { ALL_AGES, ALL_ETHNICITIES, ALL_PARTIES, BOTH_SEXES, } from "../filter-options";
import Excerpts, { ExcerptsProps } from "../excerpts";
import { Speaker } from "@lib/types";
import {
  Callout,
  CalloutContent,
  CalloutTitle,
} from "@govtechmy/myds-react/callout";

/**
 * MP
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

export interface MPProps extends ExcerptsProps {
  query: ParsedUrlQuery;
  speakers: Array<Speaker>;
  timeseries: Record<"date" | "freq", number[]>;
  top_speakers?: Array<Record<string, number>>;
  top_word_freq?: Record<string, number>;
  takwim?: TakwimTerm[] | null;
}

const MP = ({
  count,
  excerpts,
  query,
  speakers,
  timeseries,
  top_speakers,
  top_word_freq,
  takwim,
}: MPProps) => {
  const { t } = useTranslation(["home", "demografi", "party"]);
  const ref = useRef<HTMLDivElement | null>(null);
  const router = useRouter();
  const { resolvedTheme } = useTheme();

  const { uid, dewan, graf_mula } = query;
  const hasQuery = Object.keys(query).length > 0;

  const mp = uid ? String(uid) : "";
  const house = dewan ? String(dewan) : undefined;

  const [loading, setLoading] = useState<boolean>(false);
  const [ind_or_grp, setIndOrGrp] = useState<string>(
    !hasQuery || mp ? "individu" : "group"
  );
  const IS_INDIVIDU = ind_or_grp === "individu";
  const defaultTimeseries = useMemo(
    () => ({
      date: Array.from({ length: 365 }, (_, i) => i * 86400000),
      freq: [],
    }),
    []
  );
  const [useDefaultDesign, setUseDefaultDesign] = useState(false);
  const activeTimeseries = useDefaultDesign ? defaultTimeseries : timeseries;
  /**
   * Paksi carta dan slider ikut bentuk data sebenar, sama seperti
   * `dashboards/home/keyword/index.tsx`. Dahulu ia dikira daripada
   * `differenceInCalendarDays(start, end) > 1095`, tetapi hujah itu terbalik
   * (kiraannya `start - end`, jadi sentiasa negatif) lalu paksi sentiasa
   * "day", walaupun API menghantar bar bulanan ("yyyy-MM") untuk tempoh 1095
   * hari atau lebih. Tanpa tarikh dalam URL pula, tempoh itu 0 hari walaupun
   * API menggunakan tarikh mula lalainya sendiri.
   */
  const monthly = isMonthlySeries(activeTimeseries.date);
  const [range, setRange] = useState<number[]>([
    0,
    activeTimeseries.date.length > 0 ? activeTimeseries.date.length - 1 : 0,
  ]);
  const { coordinate } = useSlice(activeTimeseries, range as [number, number]);
  const chartEmpty =
    coordinate.freq.length === 0 ||
    (mp && !IS_INDIVIDU) ||
    (!mp && IS_INDIVIDU);
  const dummyFreq = useMemo(
    () => Array.from({ length: 365 }, () => Math.random() * 25 + 25),
    []
  );

  /**
   * Graf interaktif, sama seperti `dashboards/home/keyword/index.tsx`: klik
   * bar menyempitkan **senarai sitting di bawah graf sahaja**. Graf dan
   * penapis kekal, dan bar yang diklik diwarnakan.
   *
   * Bar terpilih dibaca daripada URL (`graf_mula`) dan bukan state React.
   * Klik bar menjalankan `router.push`, jadi state tempatan tidak boleh
   * dipercayai; URL pula kekal betul selepas refresh, Back dan Forward, dan
   * pada pautan yang dikongsi.
   */
  const selectedDate = typeof graf_mula === "string" ? graf_mula : undefined;

  /**
   * Warna bar sama seperti `dashboards/home/keyword/index.tsx`.
   *
   * Tiada pilihan, atau carta memaparkan bar dummy: satu nilai mencukupi.
   * Array per-titik akan tidak sepadan panjang dengan `dummyFreq`.
   */
  const barStyle = useMemo(() => {
    // SEMENTARA: kedua-dua mod cerah dan gelap memakai palet emas, dengan bar
    // terpilih turquoise, sama seperti `/cari`. Palet biru dan ungu dikekalkan
    // di bawah untuk dipulihkan kemudian.
    //
    // Untuk memulihkannya: buang komen pada empat baris itu, buang tiga baris
    // tetap di bawahnya, dan masukkan semula `resolvedTheme` ke dalam senarai
    // dependency `useMemo` di hujung blok ini. Pulihkan serentak dengan
    // `keyword/index.tsx` supaya kedua-dua halaman kekal seragam.
    //
    // const light = resolvedTheme === "light";
    // const fill = light ? COLOR.PRIMARY_H : COLOR.SECONDARY_H;
    // const border = light ? COLOR.PRIMARY : COLOR.SECONDARY;
    // const selected = light ? COLOR.PURPLE : COLOR.TURQUOISE;
    const fill = COLOR.SECONDARY_H;
    const border = COLOR.SECONDARY;
    const selected = COLOR.TURQUOISE;

    if (!selectedDate || chartEmpty)
      return { backgroundColor: fill, borderColor: border, borderWidth: 1.5 };

    // Padanan memakai `barPeriod` yang sama seperti `handleBarClick`, jadi
    // label bulanan ("2024-03") dan harian ("2024-03-15") kedua-duanya sepadan
    // dengan `graf_mula` yang berbentuk "yyyy-MM-dd".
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
   * Klik bar menulis `graf_mula` dan `graf_akhir` ke URL dan mengosongkan
   * `page`. Semua parameter lain (`uid`, `dewan`, tarikh carian, demografi)
   * dikekalkan kerana `setSearchParams` hanya menukar kunci yang diberi.
   *
   * Parameter ini sengaja berasingan daripada `tarikh_mula` dan
   * `tarikh_akhir`: kedua-duanya menyuap graf juga, dan graf tidak boleh
   * berubah bila bar diklik.
   *
   * Tempoh bar dibaca daripada label itu sendiri (`barPeriod`): "yyyy-MM"
   * untuk bar bulanan, "yyyy-MM-dd" untuk bar harian. Pengiraan memakai waktu
   * tempatan kerana carta juga memaparkan label dalam waktu tempatan.
   */
  const handleBarClick = (label: string | number) => {
    const period = barPeriod(label);
    if (!period) return;
    const { from, to } = period;

    setLoading(true);
    router.push(
      `${routes.CARI_MP}${setSearchParams(router.asPath, {
        graf_mula: format(from, "yyyy-MM-dd"),
        graf_akhir: format(to, "yyyy-MM-dd"),
        page: "",
      })}`
    );
  };

  /**
   * Selepas klik bar, bawa pengguna ke senarai yang baru disempitkan. Klik itu
   * navigasi SSR, jadi effect ini berjalan pada render selepas tarikh baharu
   * tiba. Ia turut berjalan pada pautan kongsi yang sudah mengandungi
   * `graf_mula`, dan itu memang dikehendaki.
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

  const shouldShowLiveData =
    hasQuery && ((mp && IS_INDIVIDU) || (!mp && !IS_INDIVIDU));

  const barmeter_data = top_speakers
    ? top_speakers.map(s => {
        const id = Object.keys(s)[0];
        const speaker = speakers.find(
          e => String(e.new_author_id) === id
        )?.name;
        const total = s[id];

        return { x: speaker ?? "", y: total };
      })
    : [];

  const handleModeChange = (mode: string) => {
    setIndOrGrp(prev => {
      if (prev !== mode) {
        setUseDefaultDesign(true);
      }
      return mode;
    });
  };

  useEffect(() => {
    setLoading(false);
    // Tempoh bar yang dipilih ada sasaran tatalnya sendiri di bawah graf.
    // Jangan tatal kembali ke graf selepas senarai yang disempitkan tiba.
    if (!selectedDate && hasQuery && ref && ref.current) {
      ref.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [timeseries, hasQuery, selectedDate]);

  useEffect(() => {
    setRange(
      activeTimeseries.date.length > 0
        ? [0, activeTimeseries.date.length - 1]
        : [0, 0]
    );
  }, [activeTimeseries]);

  useEffect(() => {
    if (shouldShowLiveData && useDefaultDesign) {
      setUseDefaultDesign(false);
    }
  }, [shouldShowLiveData, useDefaultDesign]);

  return (
    <Container className="divide-y divide-border">
      <Section>
        {/* Search Individual / MPs */}
        <h2 className="header text-center">
          {IS_INDIVIDU ? t("search_individual_mp") : t("search_mps")}
        </h2>

        {/* Filter */}
        <MPFilter
          onLoad={() => setLoading(true)}
          ind_or_grp={ind_or_grp}
          speakers={speakers}
          onFilter={handleModeChange}
          query={query}
          takwim={takwim}
        />

        <div className="relative mt-6 w-full" ref={ref}>
          {/* Search */}
          <h3 className="title mb-3 block leading-7">
            {hasQuery &&
            house !== undefined &&
            ((mp && IS_INDIVIDU) || (!mp && !IS_INDIVIDU))
              ? IS_INDIVIDU
                ? t("timeseries_mp", {
                    mp:
                      speakers.find(e => String(e.new_author_id) === uid)
                        ?.name ?? "",
                    house: t(house.replace("-", "_"), { ns: "common" }),
                  })
                : t("timeseries_mps", {
                    house: t(house.replace("-", "_"), { ns: "common" }),
                  })
              : ""}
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
                  // Bila tiada hasil (atau mod individu/kumpulan tidak sepadan
                  // dengan carian), carta memaparkan `dummyFreq` rawak pada
                  // kelegapan rendah. Bar itu palsu, jadi tidak boleh diklik.
                  onClick={chartEmpty ? undefined : handleBarClick}
                  interval={monthly ? "month" : "day"}
                  data={{
                    labels: coordinate.date,
                    datasets: [
                      {
                        type: "bar",
                        data: chartEmpty ? dummyFreq : coordinate.freq,
                        label: chartEmpty ? "" : t("total_words"),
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
                  data={activeTimeseries.date}
                  onChange={e => setRange(e)}
                />
                {!loading && chartEmpty && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="flex items-center gap-2 rounded-md bg-border px-3 py-1.5">
                      {!hasQuery ||
                      (mp && !IS_INDIVIDU) ||
                      (!mp && IS_INDIVIDU) ? (
                        <>
                          <MagnifyingGlassIcon className="size-6" />
                          {t("start_search")}
                        </>
                      ) : (
                        <>
                          <FaceFrownIcon className="size-6" />
                          {t("placeholder.no_results", { ns: "common" })}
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

      {/* Sasaran tatal selepas klik bar graf, seperti `keyword/index.tsx` */}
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

      {count > 0 && ((mp && IS_INDIVIDU) || (!mp && !IS_INDIVIDU)) && (
        <>
          <Excerpts
            variant="compact"
            name={
              IS_INDIVIDU
                ? (speakers.find(e => String(e.new_author_id) === uid)?.name ??
                  "")
                : ""
            }
            count={count}
            excerpts={excerpts}
            query={query}
          />
          {/* "{{ name }}"'s most spoken words */}
          {top_word_freq && (
            <section className="space-y-6 py-8 lg:space-y-8 lg:py-12">
              <h3 className="header text-center">
                {t("most_spoken_words", {
                  name: IS_INDIVIDU
                    ? `${
                        speakers.find(e => String(e.new_author_id) === uid)
                          ?.name ?? ""
                      }`
                    : "",
                })}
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
              />
            </section>
          )}
          {top_speakers && !IS_INDIVIDU && (
            <section className="space-y-6 py-8 lg:space-y-8 lg:py-12">
              <h3 className="header text-center"></h3>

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

export default MP;
