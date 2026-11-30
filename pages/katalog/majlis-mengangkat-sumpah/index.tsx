import Metadata from "@components/Metadata";
import CatalogueIndexLayout from "@data-catalogue/layout";
import CatalogueMMS from "@data-catalogue/mms";
import { useTranslation } from "@hooks/useTranslation";
import { get } from "@lib/api";
import { AnalyticsProvider } from "@lib/contexts/analytics";
import { withi18n } from "@lib/decorators";
import { routes } from "@lib/routes";
import { Page } from "@lib/types";
import { loadMmsArchive } from "@lib/mms";
import { GetStaticProps, InferGetStaticPropsType } from "next";

const CatalogueMMSPage: Page = ({
  meta,
  archive,
}: InferGetStaticPropsType<typeof getStaticProps>) => {
  const { t } = useTranslation("catalogue");

  return (
    <>
      <Metadata
        title={t("hero.header")}
        description={t("hero.description")}
        keywords={""}
      />
      <AnalyticsProvider id={meta.id}>
        <CatalogueIndexLayout>
          <CatalogueMMS archive={archive} />
        </CatalogueIndexLayout>
      </AnalyticsProvider>
    </>
  );
};

export const getStaticProps: GetStaticProps = withi18n(
  ["catalogue", "enum", "hansard"],
  async () => {
    // Term diambil daripada takwim MMS, bukan dihadkan secara tetap
    const archive = await loadMmsArchive(get);

    return {
      revalidate: 60 * 60 * 8, // on-demand ISR; 8 hours
      props: {
        meta: {
          id: routes.KATALOG_MMS,
        },
        archive,
      },
    };
  }
);

export default CatalogueMMSPage;
