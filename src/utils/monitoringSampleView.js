// Survival Monitoring (Staff/Admin): the survival KPI, condition summary and trend come from the same Admin-approved
// permanent-sample results the Analytics and Visualization module shows (GET /api/analytics/dashboard → permanentSample).
// Official full-cohort figures are used, and labelled official, only when there are no approved sample results. A missing
// rate is a dash and a month without results is a gap: never 0%.

const known = (value) => (value === null || value === undefined || value === "" || !Number.isFinite(Number(value)) ? null : Number(value));
import { coverageView, formatRate, sampleTreesContext } from "./survivalFormat.js";
import { SAMPLE_UNAVAILABLE_NOTES, sampleAvailability } from "./dashboardAnalytics.js";

const percent = formatRate;
const LOADING = "Loading approved sample monitoring results…";
// A share has no value without a denominator (shown as "—", never 0%).
const share = (part, total) => (total > 0 ? Math.round((part / total) * 100) : null);

const SAMPLE_CONDITIONS = [
  { condition: "Healthy", label: "Healthy", note: "Good condition" },
  { condition: "Damaged", label: "Damaged (Living)", note: "Surviving, needs attention" },
  { condition: "Dead", label: "Dead", note: "Did not survive" },
  { condition: "Needs Rechecking", label: "Needs Rechecking", note: "Condition not yet confirmed" },
];

// Query string for the analytics service from the page's Site and Species filters.
export function monitoringSampleQuery({ site, species } = {}) {
  const query = new URLSearchParams();
  if (site && site !== "All") query.set("site", site);
  if (species && species !== "All") query.set("species", species);
  return query.toString();
}

const officialShare = (official, field) => ((known(official?.healthy) ?? 0) + (known(official?.damaged) ?? 0) + (known(official?.dead) ?? 0) > 0
  ? known(official?.[field]) ?? 0 : null);

function keepRange(rows, trendRange) {
  if (trendRange === "all") return rows;
  return rows.slice(-(trendRange === "12" ? 12 : 6));
}

// sample: analytics permanentSample for the current filters (or null when not loaded); sampleLoading while it loads;
// sampleError when loading it failed; filtered when Site or Species filters are applied; official: { survivalRate, healthy, damaged, dead,
// healthyPercent, damagedPercent, deadPercent, trend:[{month, survivalRate}] } from approved full-cohort records.
// hasPending: submissions still await review, to explain an empty official trend honestly. An approved official rate
// outside the trend's range means the period, not the program, has no approved results.
export function monitoringSurvivalView({ hasPending = false, ...options }) {
  const view = buildSurvivalView(options);
  const points = view.trend.filter((row) => row.survivalRate !== null && row.survivalRate !== undefined);
  const trendEmpty = points.length === 0;
  const approvedElsewhere = known(options.official?.survivalRate) !== null;
  const emptyMessage = view.mode !== "official" || !trendEmpty ? view.emptyMessage
    : approvedElsewhere ? "No approved survival monitoring in the selected period."
      : hasPending ? "No approved survival monitoring yet — submitted results are awaiting review." : view.emptyMessage;
  return { ...view, emptyMessage, trendEmpty,
    trendNote: points.length === 1 ? "Only one approved monitoring period so far, so a trend cannot be established yet." : "" };
}

function buildSurvivalView({ sample, sampleLoading = false, sampleError = false, filtered = false, official, coverage = null, trendRange = "6" }) {
  const eligible = known(coverage?.eligiblePlantings) ?? 0;
  const coveragePart = eligible > 0 ? `${known(coverage.monitoredPlantings) ?? 0} of ${eligible} eligible planting records monitored` : "";
  if (!sample && sampleLoading) {
    return { mode: "loading", kpi: { title: "Overall Sample Survival Rate", value: "—", description: LOADING }, conditions: [], survivalRate: null,
      survivalLabel: "Overall Sample Survival Rate", trendTitle: "Sample Survival Rate Trend", trendSubtitle: "Permanent sample survival by month monitored (Admin-approved visits)",
      trend: [], emptyMessage: LOADING };
  }
  const sampleTrees = known(sample?.summary?.totalSampleTrees) ?? 0;
  if (sample && sampleTrees > 0) {
    const rate = known(sample.summary.survivalRate);
    const counts = new Map((sample.conditions || []).map((row) => [row.condition, known(row.count) ?? 0]));
    const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
    const officialText = known(official?.survivalRate) === null
      ? "official full-cohort survival not yet available"
      : `official full-cohort survival ${percent(official.survivalRate)}`;
    // The trees behind the rate (assessed trees of complete approved visits), then coverage and the official figure.
    const parts = [sampleTreesContext(sample.summary, sample.scope)];
    if (rate === null) parts.push("awaiting rechecking results");
    if (coveragePart) parts.push(coveragePart);
    parts.push(officialText);
    return {
      mode: "sample",
      kpi: { title: "Overall Sample Survival Rate", value: percent(rate), description: parts.join(" · ") },
      conditions: SAMPLE_CONDITIONS
        .filter(({ condition }) => condition !== "Needs Rechecking" || (counts.get(condition) || 0) > 0)
        .map(({ condition, label, note }) => ({ condition, label, note, count: counts.get(condition) || 0, percent: share(counts.get(condition) || 0, total) })),
      survivalRate: rate,
      survivalLabel: "Overall Sample Survival Rate",
      trendTitle: "Sample Survival Rate Trend",
      trendSubtitle: "Permanent sample survival by month monitored (Admin-approved visits)",
      emptyMessage: "No complete Admin-approved sample monitoring results for the selected filters.",
      trend: keepRange((sample.trend || []).map((row) => ({ month: row.period, survivalRate: known(row.rate),
        checked: known(row.checked) ?? 0, surviving: known(row.surviving) ?? 0, visits: known(row.visits) ?? 0 })), trendRange),
    };
  }
  const officialRate = known(official?.survivalRate);
  return {
    mode: "official",
    kpi: { title: "Official Full-Cohort Survival Rate", value: percent(officialRate),
      description: sample?.available === false ? `Admin-approved full cohorts · ${{ disabled: "sample monitoring analytics are not enabled",
          pilot: "sample results are limited to pilot users" }[sample.unavailableReason] || "approved sample results unavailable right now"}`
        : sample && (known(sample.summary?.pendingVisits) ?? 0) > 0 ? "Admin-approved full cohorts · sample results awaiting Admin approval"
        : sample && filtered ? "Admin-approved full cohorts, all sites · no approved sample results for the selected filters"
        : sample ? "Admin-approved full cohorts · no approved sample monitoring yet"
        : sampleError ? "Admin-approved full cohorts · approved sample results unavailable right now" : "Admin-approved full cohorts" },
    conditions: [
      { condition: "Healthy", label: "Healthy", note: "Good condition", count: official?.healthy ?? 0, percent: officialShare(official, "healthyPercent") },
      { condition: "Damaged", label: "Damaged", note: "Needs attention", count: official?.damaged ?? 0, percent: officialShare(official, "damagedPercent") },
      { condition: "Dead", label: "Dead", note: "Did not survive", count: official?.dead ?? 0, percent: officialShare(official, "deadPercent") },
    ],
    survivalRate: officialRate,
    survivalLabel: "Official Full-Cohort Survival Rate",
    trendTitle: "Official Full-Cohort Survival Trend",
    trendSubtitle: "Official full-cohort survival rate (%) over monitoring periods",
    emptyMessage: "No survival monitoring records have been submitted yet.",
    trend: official?.trend || [],
  };
}

// The four Survival Monitoring KPI cards: Overall Sample Survival Rate (with the official full-cohort figure in its note),
// Monitoring Coverage, Assessed Sample Trees and Awaiting Approval. Unknown values are a dash, never 0.
// pendingRecords: lifecycles whose latest submission awaits review (aggregate monitoring records).
export function monitoringKpiView({ survival, sample, coverage, coverageLoading = false, sampleLoading = false, pendingRecords = 0 }) {
  const availability = sample ? sampleAvailability({ permanentSample: sample }) : null;
  const summary = sample?.summary || {};
  const coverageCard = coverageLoading ? { value: "—", note: "Loading monitoring coverage…" } : coverageView(coverage);
  let assessed;
  if (!sample) assessed = { value: "—", description: sampleLoading || survival?.mode === "loading" ? LOADING : SAMPLE_UNAVAILABLE_NOTES.unavailable };
  else if (availability !== "available") assessed = { value: "—", description: SAMPLE_UNAVAILABLE_NOTES[availability] };
  else {
    const awaiting = known(summary.cohortsAwaitingRechecking) ?? 0;
    assessed = { value: String(known(summary.assessedSampleTrees) ?? known(summary.totalSampleTrees) ?? 0),
      description: `In complete Admin-approved visits${awaiting > 0 ? ` · ${awaiting} ${awaiting === 1 ? "planting" : "plantings"} awaiting rechecking` : ""}` };
  }
  const samplePending = sample && availability === "available" ? known(summary.pendingVisits) ?? 0 : 0;
  // Unknown while sample results load, or when they failed to load.
  const pendingKnown = pendingRecords !== null && Boolean(sample);
  return [
    { title: survival.kpi.title, value: survival.kpi.value, description: survival.kpi.description, tone: "green" },
    { title: "Monitoring Coverage", value: coverageCard.value, description: coverageCard.note, tone: "blue" },
    { title: "Assessed Sample Trees", value: assessed.value, description: assessed.description, tone: "total" },
    { title: "Awaiting Approval", value: pendingKnown ? String(pendingRecords + samplePending) : "—",
      description: "Submitted results not yet approved by Admin", tone: "orange" },
  ];
}
