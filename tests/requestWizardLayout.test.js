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

test("review shows resolved custom address values while the submitted workflow keeps Other for the backend", () => {
  assert.match(source, /form\.addressMunicipality === "Other" \? form\.addressMunicipalityOther : form\.addressMunicipality/);
  assert.match(source, /form\.addressProvince === "Other" \? form\.addressProvinceOther : form\.addressProvince/);
  assert.match(source, /delete workflow\.addressMunicipalityOther;\s*Object\.assign\(workflow, requestAddressPayload\(form\)\);/);
  assert.doesNotMatch(source, /addressMunicipality: form\.addressMunicipality === "Other"\s*\? form\.addressMunicipalityOther\.trim\(\)/);
  assert.doesNotMatch(source, /\{form\.addressBarangay\}, Bulan, Sorsogon/);
});

test("request wizard no longer collects planting care information", () => {
  assert.doesNotMatch(source, /Planting Care Information|caretaker|carePlan|monitoringFrequency|monitoringOther/);
  assert.doesNotMatch(styles, /participant-care/);
});

const addressGrid = source.match(/<Title>Address Information<\/Title>[\s\S]*?<Field fieldKey="street"/)[0];

test("municipality select keeps every dataset option plus Other and its Specify field", () => {
  const municipalitySelect = addressGrid.match(/<Field fieldKey="addressMunicipality"[\s\S]*?<\/select>/)[0];
  assert.match(municipalitySelect, /addressMunicipalities\.map/);
  assert.match(municipalitySelect, /<option value="Other">Other<\/option>/);
  assert.match(addressGrid, /label="Specify Municipality \/ City \*"/);
});

test("custom municipality swaps the barangay dropdown for a Specify Barangay input in the same slot", () => {
  const barangaySlot = addressGrid.match(/\{form\.addressMunicipality === "Other" \? \([\s\S]*?\) : \([\s\S]*?<\/select>\s*<\/Field>\s*\)\}/);
  assert.ok(barangaySlot, "barangay slot is a single conditional on the custom municipality");
  const [custom, supportedBranch] = barangaySlot[0].split(") : (");
  assert.match(custom, /<Field fieldKey="addressBarangay" label="Specify Barangay \*" error=\{errors\.addressBarangay\}>\s*<input /);
  assert.doesNotMatch(custom, /<select/);
  assert.match(supportedBranch, /<Field fieldKey="addressBarangay" label="Barangay \*"[\s\S]*addressBarangays\.map/);
  assert.equal(addressGrid.match(/fieldKey="addressBarangay"/g).length, 2);
});

test("wizard validates, submits and hydrates the requester address through the shared helpers", () => {
  assert.match(source, /Object\.assign\(e, requestAddressErrors\(form\)\)/);
  assert.match(source, /Object\.assign\(workflow, requestAddressPayload\(form\)\)/);
  assert.match(source, /\.\.\.hydrateRequestAddress\(request\.workflow \|\| \{\}\)/);
  assert.doesNotMatch(source, /addressBarangays\.includes\(form\.addressBarangay\)/);
});
