// Tree markers carry the site's readable ID (siteId) and its document ID (siteDocumentId); the full map identifies sites by
// document ID and the Analytics map by readable ID, so either must match.
import test from "node:test";
import assert from "node:assert/strict";
import { filterMapTrees, siteHasMatchingTree, treeOnSite } from "../src/utils/mapTrees.js";

const trees = [
  { treeId: "t1", siteId: "SITE-2026-001", siteDocumentId: "doc-a", siteName: "Bical Site", species: "Narra", condition: "Healthy", barangay: "Bical" },
  { treeId: "t2", siteId: "SITE-2026-002", siteDocumentId: "doc-b", siteName: "Zone Site", species: "Molave", condition: "Dead", barangay: "Zone 1" },
  { treeId: "t3", siteId: "legacy-site", siteName: "Legacy", species: "Narra", condition: "Damaged", barangay: "Bical" },
];

test("the site filter matches a tree by document ID or readable ID", () => {
  assert.deepEqual(filterMapTrees(trees, { site: "doc-a" }).map((tree) => tree.treeId), ["t1"]);
  assert.deepEqual(filterMapTrees(trees, { site: "SITE-2026-002" }).map((tree) => tree.treeId), ["t2"]);
  assert.deepEqual(filterMapTrees(trees, { site: "legacy-site" }).map((tree) => tree.treeId), ["t3"]);
});

test("a site finds its own trees whichever ID it is keyed by", () => {
  assert.equal(treeOnSite(trees[0], { id: "doc-a", siteId: "doc-a" }), true, "full map: siteId is the document ID");
  assert.equal(treeOnSite(trees[0], { id: "doc-a", siteId: "SITE-2026-001" }), true, "analytics map: readable ID");
  assert.equal(treeOnSite(trees[0], { id: "doc-b", siteId: "doc-b" }), false);
  assert.equal(siteHasMatchingTree({ id: "doc-b", siteId: "doc-b" }, trees, { species: "Molave" }), true);
  assert.equal(siteHasMatchingTree({ id: "doc-a", siteId: "doc-a" }, trees, { condition: "Dead" }), false);
});
