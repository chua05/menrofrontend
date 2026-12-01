import test from "node:test";
import assert from "node:assert/strict";
import {
  SORSOGON_MUNICIPALITIES,
  SORSOGON_PROVINCE,
  getSorsogonBarangays,
  isSorsogonBarangay,
  isSorsogonMunicipality,
} from "../src/utils/sorsogonAddress.js";
import { BULAN_BARANGAYS, barangayLabel } from "../src/utils/userTypes.js";
import { getBarangaysForLocation } from "../src/utils/philippineLocations.js";

// The 15 Sorsogon entries of the backend dataset (src/data/request-location-options.json).
const BACKEND_SORSOGON = [
  "Barcelona", "Bulan", "Bulusan", "Casiguran", "Castilla", "Donsol", "Gubat", "Irosin",
  "Juban", "Magallanes", "Matnog", "Pilar", "Prieto Diaz", "Santa Magdalena", "Sorsogon City",
];

test("province is Sorsogon and the municipality list matches the backend dataset", () => {
  assert.equal(SORSOGON_PROVINCE, "Sorsogon");
  assert.deepEqual([...SORSOGON_MUNICIPALITIES], BACKEND_SORSOGON);
  assert.ok(Object.isFrozen(SORSOGON_MUNICIPALITIES));
  assert.ok(!SORSOGON_MUNICIPALITIES.includes("Other"));
});

test("every municipality has unique barangays from the existing dataset, sorted by label", () => {
  for (const municipality of SORSOGON_MUNICIPALITIES) {
    const options = getSorsogonBarangays(municipality);
    assert.ok(options.length > 0, municipality);
    assert.equal(new Set(options).size, options.length, municipality);
    assert.deepEqual(new Set(options), new Set(getBarangaysForLocation("Sorsogon", municipality)), municipality);
    const labels = options.map(barangayLabel);
    assert.deepEqual(labels, [...labels].sort((a, b) => a.localeCompare(b, "en", { numeric: true })), municipality);
  }
});

test("Bulan keeps the verified BULAN_BARANGAYS values unchanged", () => {
  const bulan = getSorsogonBarangays("Bulan");
  assert.equal(bulan.length, 63);
  assert.deepEqual(new Set(bulan), new Set(BULAN_BARANGAYS));
  assert.ok(bulan.includes("ZoneVIIIPoblacion"));
});

test("unknown municipalities have no barangays", () => {
  for (const municipality of ["", "Other", "Legazpi City", "bulan", undefined]) {
    assert.deepEqual(getSorsogonBarangays(municipality), []);
  }
});

test("validity checks are scoped to Sorsogon and the selected municipality", () => {
  assert.equal(isSorsogonMunicipality("Sorsogon City"), true);
  assert.equal(isSorsogonMunicipality("Other"), false);
  assert.equal(isSorsogonMunicipality("Tabaco"), false);
  assert.equal(isSorsogonMunicipality(""), false);
  assert.equal(isSorsogonBarangay("Bulan", "Sigad"), true);
  assert.equal(isSorsogonBarangay("Gubat", "Sigad"), false);
  assert.equal(isSorsogonBarangay("Bulan", ""), false);
  assert.equal(isSorsogonBarangay("Other", "Sigad"), false);
  const gubat = getSorsogonBarangays("Gubat")[0];
  assert.equal(isSorsogonBarangay("Gubat", gubat), true);
});
