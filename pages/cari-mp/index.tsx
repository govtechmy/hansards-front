import Metadata from "@components/Metadata";
import HomeLayout from "@dashboards/home/layout";
import SearchMP from "@dashboards/home/mp";
import { get } from "@lib/api";
import { withi18n } from "@lib/decorators";
import { Page } from "@lib/types";
import { GetServerSideProps, InferGetServerSidePropsType } from "next";

/**
 * Cari MP
 * @overview Status: Live
 */

const CariMP: Page = ({
  count,
  excerpts,
  query,
  speakers,
  timeseries,
  top_speakers,
  top_word_freq,
  takwim,
}: InferGetServerSidePropsType<typeof getServerSideProps>) => {
  return (
    <>
      <Metadata keywords="hansard.parlimen.gov.my data malaysia hansards parlimen parliament" />
      <HomeLayout>
        <SearchMP
          count={count}
          excerpts={excerpts}
          query={query}
          speakers={speakers}
          timeseries={timeseries}
          top_speakers={top_speakers}
          top_word_freq={top_word_freq}
          takwim={takwim}
        />
      </HomeLayout>
    </>
  );
};

export const getServerSideProps: GetServerSideProps = withi18n(
  ["demografi", "enum", "home", "kehadiran", "party"],
  async ({ query, locale }) => {
    try {
      const { data: speakers } = await get("api/author/");

      const takwimResult = await get(
        `api/sitting/list?house=dewan-rakyat&house=dewan-negara&house=kamar-khas`
      ).catch(() => null);

      if (Object.keys(query).length === 0)
        return {
          props: {
            meta: {
              id: "home",
            },
            count: 0,
            excerpts: null,
            query: query ?? null,
            speakers,
            timeseries: {
              date: Array.from({ length: 365 }, (_, i) => i * 86400000),
              freq: [],
            },
            top_word_freq: null,
            top_speakers: null,
            takwim: takwimResult?.data ?? null,
          },
        };

      const {
        uid,
        dewan,
        tarikh_mula,
        tarikh_akhir,
        graf_mula,
        graf_akhir,
        umur,
        etnik,
        parti,
        gender,
        page,
        page_size,
      } = query;

      // The API otherwise limits word frequencies to speeches from 2008 onward.
      const startDate = tarikh_mula || (uid ? "1959-08-11" : undefined);

      /**
       * Tempoh bar graf yang diklik pengguna, sama seperti `pages/cari`. Ia
       * go to **senarai sitting sahaja**, jadi ia dipakai pada
       * `api/search-mp-doc/` dan bukan pada `api/search-plot/`: kalau graf
       * turut disempitkan, ia membina semula dirinya kepada tempoh yang baru
       * diklik dan reka bentuk graf interaktif (graf kekal, hanya senarai
       * berubah) pecah.
       *
       * Hanya string (bar) yg mempunyai nilai diterima. `?graf_mula=` yang kosong atau
       * berulang (`string[]`) diabaikan, supaya tarikh kosong tidak memanggil
       * ke API.
       */
      const one = (v: string | string[] | undefined) =>
        typeof v === "string" && v ? v : undefined;
      const listStartDate = one(graf_mula) ?? startDate;
      const listEndDate = one(graf_akhir) ?? tarikh_akhir;

      const results = await Promise.allSettled([
        get("api/search-mp-doc/", {
          uid: uid,
          house: dewan,
          window_size: 150,
          page: page ?? 1,
          page_size: page_size ?? 10,
          start_date: listStartDate,
          end_date: listEndDate,
          age_group: umur,
          ethnicity: etnik,
          party: parti,
          sex: gender,
        }),
        get("api/search-plot/", {
          uid: uid,
          house: dewan,
          start_date: startDate,
          end_date: tarikh_akhir,
          age_group: umur,
          ethnicity: etnik,
          party: parti,
          sex: gender,
        }),
      ]);

      const [excerpt, data] = results.map(e => {
        if (e.status === "rejected") return {};
        else return e.value.data;
      });

      return {
        props: {
          meta: {
            id: "/cari-mp",
          },
          count: excerpt.count ?? 0,
          excerpts: excerpt.results ?? null,
          query: query ?? null,
          speakers,
          timeseries: data.chart_data ?? {
            date: Array.from({ length: 365 }, (_, i) => i * 86400000),
            freq: [],
          },
          top_word_freq: data.top_word_freq ?? null,
          top_speakers: data.top_speakers ?? null,
          takwim: takwimResult?.data ?? null,
        },
      };
    } catch (error) {
      console.error("API error in cari-mp:", JSON.stringify(error));
      return {
        redirect: {
          destination: locale === "en-GB" ? "/en-GB/500" : "/500",
          permanent: false,
        },
      };
    }
  }
);

export default CariMP;
