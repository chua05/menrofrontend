// Survival figures on Map Visualization, from approved results only (the same rules as Analytics and Survival
// Monitoring): official full-cohort survival from each record's latest approved observation when it is a full count,
// and sample survival from approved permanent-sample trees of complete visits. No eligible data gives a null rate.
import { monitoringResults } from "./monitoringResults.js";

const rate = (surviving, total) => (total > 0 ? Number(((surviving / total) * 100).toFixed(2)) : null);

// A record without a history list keeps its counts on the record itself (older records), as the analytics service reads it.
const withHistory = (record = {}) => (Array.isArray(record.history) ? record
  : { ...record, history: record.monitoredDate || record.monitoringDate || record.createdAt ? [{ ...record }] : [] });

export function approvedResultOf(record) {
  return monitoringResults(withHistory(record)).approved;
}

export function approvedFullCohortTotals(records = []) {
  const totals = { healthy: 0, damaged: 0, dead: 0, surviving: 0, totalChecked: 0 };
  for (const record of records) {
    const approved = approvedResultOf(record);
    if (!approved?.fullCount) continue;
    totals.healthy += approved.healthy;
    totals.damaged += approved.damaged;
    totals.dead += approved.dead;
    totals.surviving += approved.healthy + approved.damaged;
    totals.totalChecked += approved.total;
  }
  return { ...totals, rate: rate(totals.surviving, totals.totalChecked) };
}

export function sampleTreeSurvival(trees = []) {
  const counted = trees.filter((tree) => tree.reviewStatus === "Approved" && tree.awaitingRechecking !== true &&
    ["Healthy", "Damaged", "Dead"].includes(tree.condition));
  const surviving = counted.filter((tree) => tree.condition !== "Dead").length;
  return { surviving, assessed: counted.length, rate: rate(surviving, counted.length) };
}
