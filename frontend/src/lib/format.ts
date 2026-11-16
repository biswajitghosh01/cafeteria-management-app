import { branding } from "../config/branding.config";

const LOCALE = branding.currencyLocale;

const money = new Intl.NumberFormat(LOCALE, {
  style: "currency",
  currency: branding.currencyCode,
  maximumFractionDigits: 2,
  minimumFractionDigits: 2,
});

const numberFmt = new Intl.NumberFormat(LOCALE);

/** Format an amount in the deployment's configured currency. */
export const formatMoney = (v: number | string): string =>
  money.format(Number(v ?? 0));

/**
 * Backward-compatible alias. Historically the app only supported Indian rupees;
 * the name is kept so existing call sites keep working, but it now honours the
 * configured currency and locale.
 */
export const formatINR = formatMoney;

export const formatNumber = (v: number | string): string =>
  numberFmt.format(Number(v ?? 0));

export const formatDate = (v: string | Date): string => {
  const d = typeof v === "string" ? new Date(v) : v;
  return d.toLocaleDateString(LOCALE, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};
export const todayISO = (): string => new Date().toISOString().slice(0, 10);
export const firstOfMonthISO = (): string => {
  const d = new Date(); d.setDate(1);
  return d.toISOString().slice(0, 10);
};

// ---------------------------------------------------------------------------
// Reporting periods
// ---------------------------------------------------------------------------

export type PeriodPreset = 'weekly' | 'monthly' | 'quarterly' | 'yearly' | 'custom';

export interface PeriodRange {
  start: string;
  end: string;
}

const toISO = (d: Date): string => {
  const y = d.getFullYear();
  const m = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${y}-${m}-${day}`;
};

/** Monday-based start of the week containing `d`. */
const startOfWeek = (d: Date): Date => {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = copy.getDay(); // 0 = Sunday
  const offset = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + offset);
  return copy;
};

/**
 * Resolve a preset (or custom range) to an inclusive start/end pair.
 *
 * The preset is always anchored to `anchor`, so "this month" means the month
 * containing the anchor date rather than whatever month the code runs in.
 */
export function resolvePeriod(
  preset: PeriodPreset,
  anchor: Date = new Date(),
  custom?: PeriodRange,
): PeriodRange {
  const y = anchor.getFullYear();
  const m = anchor.getMonth();

  switch (preset) {
    case 'weekly': {
      const start = startOfWeek(anchor);
      const end = new Date(start);
      end.setDate(end.getDate() + 6);
      return { start: toISO(start), end: toISO(end) };
    }
    case 'monthly':
      return { start: toISO(new Date(y, m, 1)), end: toISO(new Date(y, m + 1, 0)) };
    case 'quarterly': {
      const qStartMonth = Math.floor(m / 3) * 3;
      return {
        start: toISO(new Date(y, qStartMonth, 1)),
        end: toISO(new Date(y, qStartMonth + 3, 0)),
      };
    }
    case 'yearly':
      return { start: toISO(new Date(y, 0, 1)), end: toISO(new Date(y, 11, 31)) };
    case 'custom':
    default:
      if (custom?.start && custom?.end) return custom;
      // Fall back to the current month so a half-filled custom range is valid.
      return { start: toISO(new Date(y, m, 1)), end: todayISO() };
  }
}

/** "1 Nov 2026 – 30 Nov 2026" style label for a resolved range. */
export function formatPeriodRange(range: PeriodRange): string {
  return `${formatDate(range.start)} – ${formatDate(range.end)}`;
}

/** The YYYY-MM pay period covered by a range (used by the salary register). */
export function payPeriodForRange(range: PeriodRange): string {
  return range.end.slice(0, 7);
}

/** First day of the calendar month containing `iso`, as an ISO date. */
export function startOfMonthISO(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}

/** Last day of the calendar month containing `iso`, as an ISO date. */
export function endOfMonthISO(iso: string): string {
  const [y, m] = iso.slice(0, 7).split('-').map(Number);
  const last = new Date(y, m, 0);
  return toISO(last);
}

/** "November 2026" for the month containing `iso`. */
export function formatMonth(iso: string): string {
  const [y, m] = iso.slice(0, 7).split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(LOCALE, {
    month: "long",
    year: "numeric",
  });
}

/** Shift a resolved range back/forward by one step of the given preset. */
export function shiftPeriod(preset: PeriodPreset, range: PeriodRange, by: 1 | -1): PeriodRange {
  const start = new Date(`${range.start}T00:00:00`);
  const end = new Date(`${range.end}T00:00:00`);
  const anchor = new Date(start);

  switch (preset) {
    case 'weekly': {
      const s = new Date(start); s.setDate(s.getDate() + by * 7);
      const e = new Date(end); e.setDate(e.getDate() + by * 7);
      return { start: toISO(s), end: toISO(e) };
    }
    case 'monthly': {
      const s = new Date(start.getFullYear(), start.getMonth() + by, 1);
      const e = new Date(start.getFullYear(), start.getMonth() + by + 1, 0);
      return { start: toISO(s), end: toISO(e) };
    }
    case 'quarterly': {
      const s = new Date(start.getFullYear(), start.getMonth() + by * 3, 1);
      const e = new Date(start.getFullYear(), start.getMonth() + by * 3 + 3, 0);
      return { start: toISO(s), end: toISO(e) };
    }
    case 'yearly': {
      const s = new Date(start.getFullYear() + by, 0, 1);
      const e = new Date(start.getFullYear() + by, 11, 31);
      return { start: toISO(s), end: toISO(e) };
    }
    default:
      return resolvePeriod('custom', anchor, range);
  }
}
