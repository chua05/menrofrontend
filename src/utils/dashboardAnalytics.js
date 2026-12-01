// Admin/Staff dashboard figures, read from the analytics service (GET /api/analytics/dashboard) so the dashboard and the
// Analytics and Visualization module show the same numbers from the same rules. Permanent-sample survival (Admin-approved
// Monitor Planted Trees visits) and official full-cohort survival stay separate and are labelled as such. A missing value is
// unknown ("—"), never 0 or 0%.

const known = (value) => (value === null || value === undefined || value === "" || !Number.isFinite(Number(value)) ? null : Number(value));
const percent = (value) => (known(value) === null ? "—" : `${Number(Number(value).toFixed(2))}%`);

export function managementFigures(analytics) {
  const summary = analytics?.summary || {};
  return {
    totalDistributed: known(summary.totalSaplingsDistributed),
    totalPlanted: known(summary.totalTreesPlanted),
    verifiedReports: known(summary.verifiedPlantingReports),
    sampleSurvivalRate: known(summary.sampleSurvivalRate),
    officialSurvivalRate: known(summary.overallSurvivalRate),
    sampleTrees: known(analytics?.permanentSample?.summary?.totalSampleTrees) ?? 0,
  };
}

// "missing" when the response has no permanentSample section (a backend without the sample contract); "disabled" when
// sample analytics are switched off; "restricted" for users outside a pilot release; "unavailable" when the backend could
// not read them; otherwise "available".
export function sampleAvailability(analytics) {
  const sample = analytics?.permanentSample;
  if (!sample || typeof sample !== "object" || !sample.summary) return "missing";
  if (sample.available === false) return { disabled: "disabled", pilot: "restricted" }[sample.unavailableReason] || "unavailable";
  return "available";
}
// Why there are no sample results, for each state other than "available" (shared by Dashboard, Analytics and Survival Monitoring).
export const SAMPLE_UNAVAILABLE_NOTES = Object.freeze({
  missing: "Sample results are not provided by the server",
  unavailable: "Approved sample results could not be loaded",
  disabled: "Sample monitoring analytics are not enabled",
  restricted: "Sample results are limited to pilot users",
});

export function survivalCardView(analytics) {
  const figures = managementFigures(analytics);
  const availability = sampleAvailability(analytics);
  const sampleSummary = analytics?.permanentSample?.summary || {};
  if (figures.sampleSurvivalRate === null) {
    if (!analytics) return { label: "Sample Survival Rate", value: "—", note: "Monitoring data unavailable" };
    const officialPart = figures.officialSurvivalRate === null ? "" : ` · official full-cohort survival ${percent(figures.officialSurvivalRate)}`;
    if (availability !== "available") return { label: "Sample Survival Rate", value: "—", note: `${SAMPLE_UNAVAILABLE_NOTES[availability]}${officialPart}` };
    if ((known(sampleSummary.cohortsAwaitingRechecking) ?? 0) > 0) {
      return { label: "Sample Survival Rate", value: "—", note: `Approved sample results awaiting rechecking${officialPart}` };
    }
    return { label: "Sample Survival Rate", value: "—", note: figures.officialSurvivalRate === null
      ? "No Admin-approved sample monitoring yet"
      : `No approved sample monitoring yet${officialPart}` };
  }
  const official = figures.officialSurvivalRate === null
    ? "official full-cohort survival not yet available"
    : `official full-cohort survival ${percent(figures.officialSurvivalRate)}`;
  // The tree count is the rate's denominator when the backend reports it (assessed trees of complete approved visits).
  const assessed = known(sampleSummary.assessedSampleTrees);
  const trees = assessed ?? figures.sampleTrees;
  const what = `${trees} ${assessed === null ? "sample" : "assessed sample"} ${trees === 1 ? "tree" : "trees"}${analytics?.permanentSample?.scope === "own" ? " in your approved visits" : ""}`;
  return { label: "Sample Survival Rate", value: percent(figures.sampleSurvivalRate), note: `${what} · ${official}` };
}

// The last six months of the analytics trends. Planting is grouped by planting month and distribution by release month (as in
// Analytics); the survival line is official full-cohort survival, and a month without official observations is a gap.
// A trend absent from the response is unknown (null), never 0: the backend returns every month of the period, with 0 for a
// confirmed month without releases or planting.
export function monthlyActivityView(analytics, months = 6) {
  const rowsOf = (field) => (Array.isArray(analytics?.[field]) ? analytics[field] : []);
  const distribution = rowsOf("distributionTrend"), planting = rowsOf("plantingTrend"), survival = rowsOf("survivalTrend");
  if (!planting.length && !distribution.length) return [];
  const periods = (planting.length ? planting : distribution).map((row) => row.period).slice(-months);
  const value = (rows, period, field) => rows.find((row) => row.period === period)?.[field];
  return periods.map((period) => ({
    month: String(period).split(" ")[0],
    period,
    allocated: known(value(distribution, period, "count")),
    planted: known(value(planting, period, "count")),
    survivalRate: known(value(survival, period, "rate")),
  }));
}

// "unavailable" when the API response has no distribution trend (old backend, missing field); "empty" when the backend
// confirms no releases in any month of the period; "data" otherwise.
export function distributionTrendState(analytics) {
  const rows = analytics?.distributionTrend;
  if (!Array.isArray(rows)) return "unavailable";
  return rows.some((row) => Number(row?.count) > 0) ? "data" : "empty";
}

// Survival by barangay: Admin-approved sample rates when any exist (labelled Sample), otherwise official full-cohort rates.
export function barangaySurvivalView(analytics, limit = 7) {
  const rows = analytics?.barangaySurvival || [];
  const figures = managementFigures(analytics);
  const sampleRows = rows.filter((row) => known(row.sampleRate) !== null);
  if (sampleRows.length) {
    return { mode: "sample", title: "Sample Survival Rate by Barangay", centerLabel: "Sample", center: percent(figures.sampleSurvivalRate),
      rows: sampleRows.map((row) => ({ barangay: row.barangay, rate: known(row.sampleRate), officialRate: known(row.rate), trees: known(row.sampleMonitored) ?? 0 }))
        .sort((a, b) => b.rate - a.rate).slice(0, limit) };
  }
  const officialRows = rows.filter((row) => known(row.rate) !== null);
  if (officialRows.length) {
    return { mode: "official", title: "Official Survival Rate by Barangay", centerLabel: "Official", center: percent(figures.officialSurvivalRate),
      rows: officialRows.map((row) => ({ barangay: row.barangay, rate: known(row.rate), officialRate: known(row.rate), trees: known(row.monitored) ?? 0 }))
        .sort((a, b) => b.rate - a.rate).slice(0, limit) };
  }
  return { mode: "none", title: "Survival Rate by Barangay", centerLabel: "Survival", center: "—", rows: [] };
}
