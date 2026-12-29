import { At, Hero } from "@components/index";
import { useTranslation } from "@hooks/useTranslation";
import { DewanNegaraIcon } from "@icons/dewan/dewan-negara";
import { DewanRakyatIcon } from "@icons/dewan/dewan-rakyat";
import { cn } from "@lib/helpers";
import { routes } from "@lib/routes";
import { useRouter } from "next/router";
import { ReactNode } from "react";

/**
 * Catalogue Index Layout
 * @overview Status: Live
 */

const CatalogIndexLayout = ({ children }: { children: ReactNode }) => {
  const { t } = useTranslation("catalogue");
  const { pathname } = useRouter();

  const TAB_OPTIONS = [
    {
      icon: DewanNegaraIcon,
      name: "dewan_negara",
      path: routes.KATALOG_DN,
    },
    {
      icon: DewanNegaraIcon,
      name: "carian_majlis_mengangkat_sumpah",
      path: routes.KATALOG_MMS,
    },
    {
      icon: DewanRakyatIcon,
      name: "dewan_rakyat",
      path: routes.KATALOG_DR,
    },
    {
      icon: DewanRakyatIcon,
      name: "kamar_khas",
      path: routes.KATALOG_KK,
    },
  ];

  return (
    <>
      <Hero
        background="gold"
        category={[t("hero.category"), "text-secondary"]}
        header={[t("hero.header")]}
        description={[t("hero.description")]}
      />

      <nav className="sticky top-14 z-20 flex h-14 justify-start overflow-hidden border-b border-b-border bg-background min-[350px]:justify-center">
        <div
          className="flex snap-x snap-mandatory scroll-px-9 flex-nowrap overflow-x-auto max-sm:justify-start
          [&::-webkit-scrollbar-thumb]:rounded-full
          [&::-webkit-scrollbar-thumb]:bg-gray-400/45
          [&::-webkit-scrollbar-track]:bg-transparent 
          [&::-webkit-scrollbar]:h-1"
        >
          {TAB_OPTIONS.map(tab => {
            const isPath = pathname.includes(tab.path);
            return (
              <div key={tab.path} className="shrink-0 snap-start">
                <At
                  href={tab.path}
                  scrollTop={false}
                  className="flex h-full min-w-[56px] cursor-pointer items-center justify-center"
                >
                  <div
                    className={cn(
                      isPath && "bg-bg-black-50 dark:bg-bg-black-200",
                      "relative flex h-full flex-col items-center justify-center p-4.5"
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <tab.icon
                        className={cn(
                          "size-6",
                          isPath ? "text-txt-black-900" : "text-txt-black-500"
                        )}
                      />
                      <div
                        className={cn(
                          "flex items-center gap-2",
                          isPath ? "text-txt-black-900" : "text-txt-black-500"
                        )}
                      >
                        <span className="whitespace-nowrap text-base font-medium">
                          {t(tab.name, { ns: "common" })}
                        </span>
                      </div>
                    </div>
                    {isPath && (
                      <div className="absolute top-0 inline-flex h-[2px] w-full min-w-[56px] rounded-full bg-secondary" />
                    )}
                  </div>
                </At>
              </div>
            );
          })}
        </div>
      </nav>

      {children}
    </>
  );
};

export default CatalogIndexLayout;
