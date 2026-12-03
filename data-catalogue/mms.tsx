import { Container } from "@components/index";
import { useTranslation } from "@hooks/useTranslation";
import { buildMmsCatalogue } from "@lib/mms";
import { ArchiveMMS } from "@lib/types";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { MesyuaratDates } from "./dates";

/**
 * Katalog Majlis Mengangkat Sumpah
 * @overview Status: In-development
 */

interface CatalogueMMSProps {
  archive: ArchiveMMS;
}

const Sidebar = dynamic(() => import("@components/Sidebar"), {
  loading: () => <div className="h-full w-60" />,
  ssr: false,
});

const CatalogueMMS = ({ archive }: CatalogueMMSProps) => {
  const { t } = useTranslation(["catalogue", "common", "enum"]);
  const scrollRef = useRef<Record<string, HTMLElement | null>>({});
  const [selected, setSelected] = useState<string>("");

  const data = useMemo(() => buildMmsCatalogue(archive), [archive]);

  useEffect(() => {
    scrollRef.current[selected]?.scrollIntoView({ behavior: "smooth" });
  }, [selected]);

  useEffect(() => {
    let observer: MutationObserver | null = null;
    let safety: ReturnType<typeof setTimeout> | undefined;

    const stop = () => {
      observer?.disconnect();
      observer = null;
      if (safety !== undefined) clearTimeout(safety);
      safety = undefined;
    };

    const goToHash = (initial: boolean) => {
      stop();
      const id = decodeURIComponent(window.location.hash.replace(/^#/, ""));
      // Tiada hash: biarkan halaman pada kedudukan asalnya
      if (!id) return;

      const scroll = (el: HTMLElement) =>
        el.scrollIntoView({ behavior: initial ? "auto" : "smooth" });

      const present = document.getElementById(id);
      if (present) {
        scroll(present);
        return;
      }

      observer = new MutationObserver(() => {
        const el = document.getElementById(id);
        if (!el) return;
        stop();
        scroll(el);
      });
      observer.observe(document.body, { childList: true, subtree: true });

      safety = setTimeout(stop, 10000);
    };

    const onHashChange = () => goToHash(false);

    goToHash(true);
    window.addEventListener("hashchange", onHashChange);
    return () => {
      stop();
      window.removeEventListener("hashchange", onHashChange);
    };
  }, []);

  return (
    <Container className="pl-1.5 pr-3">
      <Sidebar
        data={data}
        onClick={selected => {
          window.location.hash = selected;
          setSelected(selected);
        }}
      >
        <div className="flex h-full w-full flex-col pb-6 pl-4.5 pt-3 sm:pl-8 lg:pb-8">
          {data.length > 0 ? (
            data.map(({ id, penggal, yearRange }) => {
              const parlimen_id = `parlimen-${id}`;
              return (
                <div key={id} className="flex flex-col">
                  <div className="sticky top-28 z-20 flex items-center gap-3 bg-background py-3">
                    <h2
                      className="header scroll-mt-40 break-all max-sm:line-clamp-1 sm:whitespace-nowrap lg:scroll-mt-28"
                      id={parlimen_id}
                    >
                      {t("parlimen", {
                        ns: "enum",
                        count: Number(id),
                        ordinal: true,
                      })}
                      {yearRange}
                    </h2>
                    <span className="hidden h-0.5 w-full border border-slate-200 dark:border-zinc-700 sm:block" />
                  </div>

                  <div className="space-y-8 pb-[42px]">
                    {penggal.map(s => {
                      const penggal_id = `${parlimen_id}-penggal-${s.id}`;
                      return (
                        <div key={s.id}>
                          <div className="flex grow items-center gap-3 pt-3">
                            <h3
                              id={penggal_id}
                              ref={ref => (scrollRef.current[penggal_id] = ref)}
                              className="flex w-fit scroll-mt-[168px] flex-wrap text-lg font-semibold sm:whitespace-nowrap"
                            >
                              {t("penggal_full", { ns: "enum", n: s.id })}
                              {s.yearRange}
                            </h3>
                            <span className="hidden h-0.5 w-full border border-dashed border-otl-gray-200 dark:border-zinc-700 sm:block" />
                          </div>
                          <div className="pb-6 pt-6">
                            <MesyuaratDates
                              sitting_list={s.sitting_list}
                              house="mms"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          ) : (
            <p className="p-2 pt-16 text-zinc-500 lg:p-8">
              {t("no_entries", { ns: "common" })}.
            </p>
          )}
        </div>
      </Sidebar>
    </Container>
  );
};

export default CatalogueMMS;
