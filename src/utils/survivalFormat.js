// Survival rates and Monitoring Coverage are written the same way on every page (Dashboard, Analytics, Survival
// Monitoring, Map). A rate is shown with two decimals; an unknown rate is a dash, never 0%.

const known = (value) => (value === null || value === undefined || value === "" || !Number.isFinite(Number(value)) ? null : Number(value));

export function formatRate(value) {
  return known(value) === null ? "—" : `${Number(value).toFixed(2)}%`;
}

// Monitoring Coverage from the analytics service (monitoringCoverage): planting records with a complete approved
// assessment among those whose monitoring period has opened. N/A when no planting is due yet.
export function coverageView(coverage) {
  if (!coverage || typeof coverage !== "object") return { value: "—", note: "Coverage data unavailable", available: false };
  const eligible = known(coverage.eligiblePlantings) ?? 0;
  if (eligible <= 0) return { value: "N/A", note: "No planting records are due for monitoring yet", available: true };
  const monitored = known(coverage.monitoredPlantings) ?? 0;
  return { value: formatRate(coverage.rate), note: `${monitored} of ${eligible} eligible planting records`, available: true };
}

// "9 of 10 assessed sample trees alive": the numerator and denominator of the sample survival rate.
export function sampleTreesContext(summary = {}, scope = "all") {
  const own = scope === "own" ? " in your approved visits" : "";
  const assessed = known(summary.assessedSampleTrees);
  if (assessed === null) {
    const total = known(summary.totalSampleTrees) ?? 0;
    return `${total} sample ${total === 1 ? "tree" : "trees"}${own}`;
  }
  const surviving = known(summary.survivingSampleTrees) ?? 0;
  return `${surviving} of ${assessed} assessed sample ${assessed === 1 ? "tree" : "trees"} alive${own}`;
}
