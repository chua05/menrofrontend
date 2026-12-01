// Planting Sites: a site's Tree Condition and Survival Rate come from approved monitoring through the analytics service
// (GET /analytics/dashboard → siteMap: latest approved full-cohort observation per planting, classified Healthy /
// Needs Attention / Critical / Not Yet Monitored). The stored site fields are only set when a site is created.

export function siteConditionsFrom(analytics) {
  const rows = Array.isArray(analytics?.siteMap) ? analytics.siteMap : [];
  return new Map(rows.filter((row) => row?.id).map((row) => [row.id, { treeCondition: row.treeCondition || "Not Yet Monitored",
    survivalRate: row.survivalRate ?? null }]));
}

export function applySiteCondition(site, conditions) {
  const condition = site && conditions?.get(site.id);
  return condition ? { ...site, ...condition, conditionSource: "approved" } : site;
}
