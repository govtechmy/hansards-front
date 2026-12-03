import { endOfMonth } from "date-fns";

/**
 * Label tarikh bar graf daripada `api/search-plot/` (hansard-mod-api,
 * `resampleSeries` dalam `src/utils/time/period.util.ts`):
 *
 * - `"yyyy-MM"` apabila backend mengumpul ikut bulan (tempoh 1095 hari atau
 *   lebih, peraturan `isMonthlyResample` backend);
 * - `"yyyy-MM-dd"` apabila ikut hari.
 *
 * Bentuk label itu sendiri menentukan sama ada satu bar ialah sebulan atau
 * sehari. Frontend tidak meneka daripada `tarikh_mula` dan `tarikh_akhir`,
 * kerana tanpa tarikh dalam URL backend memakai tarikh mula lalainya sendiri
 * (`deriveDefaultStartDateDR`) yang frontend tidak tahu.
 */
const MONTH_LABEL = /^(\d{4})-(\d{2})$/;
const DAY_LABEL = /^(\d{4})-(\d{2})-(\d{2})$/;

export type BarPeriod = { from: Date; to: Date };

/**
 * Tempoh yang diwakili oleh satu bar graf.
 *
 * Tarikh dibina dalam waktu tempatan dengan sengaja (`new Date(y, m, d)`,
 * bukan `new Date("2024-03-01")` yang dibaca sebagai UTC), supaya
 * `format(..., "yyyy-MM-dd")` memulangkan tarikh yang sama dengan label.
 *
 * @param label Label paksi-x bar yang diklik
 * @returns `{ from, to }`, atau `null` jika label bukan tarikh yang dikenali
 */
export function barPeriod(label: unknown): BarPeriod | null {
  if (typeof label !== "string") return null;

  const month = MONTH_LABEL.exec(label);
  if (month) {
    const year = Number(month[1]);
    const monthIndex = Number(month[2]) - 1;
    const from = new Date(year, monthIndex, 1);
    if (from.getFullYear() !== year || from.getMonth() !== monthIndex)
      return null;
    return { from, to: endOfMonth(from) };
  }

  const day = DAY_LABEL.exec(label);
  if (day) {
    const year = Number(day[1]);
    const month = Number(day[2]) - 1;
    const dayOfMonth = Number(day[3]);
    const date = new Date(year, month, dayOfMonth);
    // Date melimpah untuk bulan/hari tidak sah, jadi semak semua komponennya.
    if (
      date.getFullYear() !== year ||
      date.getMonth() !== month ||
      date.getDate() !== dayOfMonth
    )
      return null;
    return { from: date, to: date };
  }

  return null;
}

/**
 * Siri dikumpul ikut bulan jika label pertamanya `"yyyy-MM"`. Digunakan untuk
 * paksi carta dan slider supaya sepadan dengan bentuk data sebenar.
 */
export const isMonthlySeries = (dates: ReadonlyArray<unknown>): boolean =>
  typeof dates[0] === "string" && MONTH_LABEL.test(dates[0]);
