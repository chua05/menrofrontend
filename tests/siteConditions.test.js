// Planting Sites shows each site's condition and survival from approved monitoring (the analytics siteMap), not the
// stored site fields that nothing updates. Sites outside the analytics map keep their stored values.
import test from "node:test";
import assert from "node:assert/strict";
import { applySiteCondition, siteConditionsFrom } from "../src/utils/siteConditions.js";

const analytics = { siteMap: [
  { id: "doc-a", siteId: "SITE-2026-001", treeCondition: "Needs Attention", survivalRate: 90 },
  { id: "doc-b", siteId: "SITE-2026-002", treeCondition: "Not Yet Monitored", survivalRate: null },
] };

test("approved site condition and survival replace the stored placeholders", () => {
  const conditions = siteConditionsFrom(analytics);
  const site = { id: "doc-a", siteId: "SITE-2026-001", treeCondition: "Not Yet Monitored", survivalRate: null };
  assert.deepEqual(applySiteCondition(site, conditions), { ...site, treeCondition: "Needs Attention", survivalRate: 90, conditionSource: "approved" });
  assert.equal(applySiteCondition({ id: "doc-b" }, conditions).treeCondition, "Not Yet Monitored");
});

test("unknown sites, missing analytics and empty input are left as they are", () => {
  const site = { id: "doc-z", treeCondition: "Healthy", survivalRate: 80 };
  assert.equal(applySiteCondition(site, siteConditionsFrom(analytics)), site);
  assert.equal(applySiteCondition(site, siteConditionsFrom(null)), site);
  assert.equal(applySiteCondition(null, siteConditionsFrom(analytics)), null);
});
