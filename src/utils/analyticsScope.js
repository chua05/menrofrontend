// The period each analytics figure covers. KPIs cover all time unless a date range is selected; the monthly charts
// cover the months the analytics service returned (the last six months by default, or the selected range).
export const dateLabel = (value) => {
  const [year, month, day] = String(value || "").split("-").map(Number);
  if (!year || !month || !day) return "";
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })
    .format(new Date(Date.UTC(year, month - 1, day)));
};

export function kpiPeriodLabel(filters = {}) {
  const from = dateLabel(filters.dateFrom), to = dateLabel(filters.dateTo);
  if (from && to) return `${from} – ${to}`;
  if (from) return `From ${from}`;
  if (to) return `Up to ${to}`;
  return "All time";
}

export function chartPeriodLabel(trend) {
  const rows = Array.isArray(trend) ? trend.filter((row) => row?.period) : [];
  if (!rows.length) return "";
  const first = rows[0].period, last = rows.at(-1).period;
  return first === last ? String(first) : `${first} – ${last}`;
}
