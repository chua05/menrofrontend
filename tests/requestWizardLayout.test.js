import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(
  new URL("../src/pages/ParticipantSaplingRequestWizard.jsx", import.meta.url),
  "utf8",
);
const styles = readFileSync(
  new URL("../src/styles/seedling-requests.css", import.meta.url),
  "utf8",
);

test("request wizard uses shared section layout hooks for conditional content", () => {
  for (const className of [
    "participant-coordinate-grid",
    "participant-supporting-section",
    "participant-review-section",
  ]) {
    assert.match(source, new RegExp(`className=\\"[^\\"]*${className}`));
    assert.match(styles, new RegExp(`\\.${className}`));
  }
});

test("review confirmation and actions remain separate flow-layout rows", () => {
  assert.match(styles, /\.participant-confirmation-row\s*\{[^}]*margin-top:\s*24px/s);
  assert.match(styles, /\.participant-request-form \.sr-wizard-actions\s*\{[^}]*margin-top:\s*24px/s);
  assert.doesNotMatch(styles, /\.participant-confirmation[^}]*position:\s*absolute/s);
});

test("wizard does not schedule uncancelled Leaflet invalidation timers", () => {
  assert.doesNotMatch(source, /setTimeout\([^)]*invalidateSize/s);
  assert.match(source, /createLeafletResizeScheduler/);
  assert.match(source, /observer\?\.disconnect\(\)/);
  assert.match(source, /scheduler\.dispose\(\)/);
});

test("requester address uses dependent PSGC fields and preserves the Bulan barangay list", () => {
  assert.match(source, /getPhilippineProvinces/);
  assert.match(source, /getMunicipalitiesForProvince\(form\.addressProvince\)/);
  assert.match(source, /key === "addressProvince"[\s\S]*addressMunicipality: ""[\s\S]*addressBarangay: ""/);
  assert.match(source, /key === "addressMunicipality"[\s\S]*addressBarangay: ""/);
  assert.match(source, /getBarangaysForLocation/);
  assert.match(source, /<SelectBarangay/);
  assert.match(source, /<select value=\{form\.addressBarangay\}/);
  assert.doesNotMatch(source, /placeholder="Enter barangay name"/);
  assert.doesNotMatch(source, /Manual barangay input for locations outside Bulan/i);
});

test("review and submitted workflow use resolved custom address values", () => {
  assert.match(source, /addressProvince: form\.addressProvince === "Other"[\s\S]*form\.addressProvinceOther\.trim\(\)/);
  assert.match(source, /addressMunicipality: form\.addressMunicipality === "Other"[\s\S]*form\.addressMunicipalityOther\.trim\(\)/);
  assert.match(source, /addressBarangay: form\.addressBarangay\.trim\(\)/);
  assert.doesNotMatch(source, /\{form\.addressBarangay\}, Bulan, Sorsogon/);
});

test("request wizard no longer collects planting care information", () => {
  assert.doesNotMatch(source, /Planting Care Information|caretaker|carePlan|monitoringFrequency|monitoringOther/);
  assert.doesNotMatch(styles, /participant-care/);
});

test("municipality select offers no Other option while province select keeps it", () => {
  const provinceSelect = source.match(/<Field fieldKey="addressProvince"[\s\S]*?<\/select>/)[0];
  const municipalitySelect = source.match(/<Field fieldKey="addressMunicipality"[\s\S]*?<\/select>/)[0];
  assert.match(provinceSelect, /<option value="Other">Other<\/option>/);
  assert.match(municipalitySelect, /addressMunicipalities\.map/);
  assert.doesNotMatch(municipalitySelect, /<option value="Other"/);
});
