type Cycle = { term: number; session: number; meeting: number | null };

/**
 * Pautan breadcrumb butiran hansard ke katalog. `mesyuarat_link` hanya ada
 * jika sitting mempunyai mesyuarat (MMS tiada mesyuarat, `meeting` null).
 */
export const buildCatalogueLinks = (
  catalogueRoute: string,
  cycle: Cycle
): {
  parlimen_link: string;
  penggal_link: string;
  mesyuarat_link: string | null;
} => {
  const parlimen_link = `${catalogueRoute}#parlimen-${cycle.term}`;
  const penggal_link = `${parlimen_link}-penggal-${cycle.session}`;
  const mesyuarat_link =
    cycle.meeting != null ? `${penggal_link}-mesyuarat-${cycle.meeting}` : null;
  return { parlimen_link, penggal_link, mesyuarat_link };
};
