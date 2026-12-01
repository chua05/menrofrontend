// Filtering for permanent-sample tree markers on the full Planting Sites Map. Each tree is matched on its own
// barangay, site, species and latest condition, never on its parent site's aggregate fields.

// One barangay or species however it was typed: "Zone VIII Poblacion" and "ZoneVIIIPoblacion" are one place.
const canonical = (value) => String(value || "").toLocaleLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
const active = (value) => value && value !== "All";

// A tree carries its site's readable ID (siteId) and document ID (siteDocumentId); a site may be keyed by either.
const treeSiteKeys = (tree) => [tree.siteId, tree.siteDocumentId].filter(Boolean);
export function treeOnSite(tree, site = {}) {
  const keys = treeSiteKeys(tree);
  if (keys.length) return [site.id, site.siteId].some((value) => value && keys.includes(value));
  return Boolean(tree.siteName) && tree.siteName === site.siteName;
}

export function treeMatches(tree, { barangay, site, species, condition } = {}) {
  if (active(barangay) && canonical(tree.barangay) !== canonical(barangay)) return false;
  if (active(site) && !treeSiteKeys(tree).includes(site) && tree.siteName !== site) return false;
  if (active(species) && canonical(tree.species) !== canonical(species)) return false;
  if (active(condition) && tree.condition !== condition) return false;
  return true;
}

export function filterMapTrees(trees, filters = {}) {
  return trees.filter((tree) => treeMatches(tree, filters));
}

// A site with no direct species or condition field still matches when one of its own trees does.
export function siteHasMatchingTree(site, trees, { species, condition } = {}) {
  return trees.some((tree) => treeOnSite(tree, site) && treeMatches(tree, { species, condition }));
}
