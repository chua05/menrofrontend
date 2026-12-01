import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  BULAN_BARANGAYS, REGISTRATION_MUNICIPALITY, REGISTRATION_PROVINCE, barangayLabel, getBarangayOptions, isBarangayValidFor, userTypeField,
} from "../src/utils/userTypes.js";
import { SORSOGON_MUNICIPALITIES, getSorsogonBarangays } from "../src/utils/sorsogonAddress.js";

const source = readFileSync(new URL("../src/pages/RegisterPage.jsx", import.meta.url), "utf8");
const municipalitySelect = source.match(/<select id="register-municipality"[\s\S]*?<\/select>/)[0];
const barangaySelect = source.match(/<select id="register-barangay"[\s\S]*?<\/select>/)[0];
// Registration form state and address validation live in a pure helper used by RegisterPage.
const formLogic = readFileSync(new URL("../src/utils/registrationForm.js", import.meta.url), "utf8");

test("legacy userTypes registration exports stay unchanged for other modules", () => {
  assert.equal(REGISTRATION_PROVINCE, "Sorsogon");
  assert.equal(REGISTRATION_MUNICIPALITY, "Bulan");
  assert.equal(getBarangayOptions("Bulan").length, 63);
  assert.equal(isBarangayValidFor("Bulan", "Sigad"), true);
  assert.equal(isBarangayValidFor("Gubat", "Sigad"), false);
});

test("register page uses the shared Sorsogon helper, not the Bulan-only list", () => {
  assert.match(source, /from "\.\.\/utils\/sorsogonAddress"/);
  assert.doesNotMatch(source, /REGISTRATION_MUNICIPALITIES|REGISTRATION_MUNICIPALITY\b|getBarangayOptions|isBarangayValidFor/);
  assert.equal(SORSOGON_MUNICIPALITIES.length, 15);
});

test("province stays read-only Sorsogon and municipality starts empty", () => {
  assert.match(source, /province: SORSOGON_PROVINCE,\s*municipality: "",/);
  assert.match(source, /id="register-province"[^>]*readOnly/);
  assert.match(source, /label="Municipality \/ City \*" htmlFor="register-municipality" error=\{errors\.municipality\}/);
  assert.match(source, /province: form\.province,\s*municipality: form\.municipality/);
});

test("municipality is an enabled dropdown of every Sorsogon entry without Other", () => {
  assert.doesNotMatch(municipalitySelect, /disabled/);
  assert.match(municipalitySelect, /<option value="">Select Municipality \/ City<\/option>/);
  assert.match(municipalitySelect, /SORSOGON_MUNICIPALITIES\.map/);
  assert.doesNotMatch(municipalitySelect, /Other/);
});

test("municipality is required and must be a Sorsogon entry", () => {
  assert.match(formLogic, /if \(!isSorsogonMunicipality\(form\.municipality\)\) errors\.municipality = "Please select a municipality or city\."/);
  assert.match(source, /registrationAddressErrors\(form\)/);
});

test("barangay is disabled until a municipality is selected and lists only its barangays", () => {
  assert.match(barangaySelect, /disabled=\{!form\.municipality\}/);
  assert.match(barangaySelect, /\{form\.municipality \? "Select Barangay" : "Select Municipality \/ City first"\}/);
  assert.match(barangaySelect, /getSorsogonBarangays\(form\.municipality\)\.map/);
  assert.match(barangaySelect, /<option key=\{barangay\} value=\{barangay\}>\{barangayLabel\(barangay\)\}<\/option>/);
});

test("changing municipality clears the barangay and barangay is validated against it", () => {
  assert.match(formLogic, /field === "municipality" \? \{ barangay: "" \} : \{\}/);
  assert.match(formLogic, /isSorsogonBarangay\(form\.municipality, form\.barangay\)/);
});

test("shared userTypeField sector rules stay unchanged for Profile pages; Registration no longer uses them", () => {
  assert.equal(userTypeField("Barangay Official").kind, "barangay");
  assert.equal(userTypeField("Volunteer").kind, "barangay");
  for (const t of ["Organization Member", "Student / School Representative", "Government Employee", "Private Sector Representative", "Other"]) {
    assert.equal(userTypeField(t).kind, "detail");
  }
  assert.equal(userTypeField(""), null);
  assert.doesNotMatch(source, /conditionalField|userTypeField/);
});

test("barangay display labels are readable while option values stay dataset strings", () => {
  const expected = {
    "SanJuanBag-O": "San Juan Bag-o", ZoneIIIPoblacion: "Zone III Poblacion", SantaRemedios: "Santa Remedios",
    "G.DelPilar": "G. Del Pilar", "J.P.Laurel": "J. P. Laurel", PadreDiaz: "Padre Diaz", Sigad: "Sigad", "Osmeña": "Osmeña",
  };
  for (const [value, label] of Object.entries(expected)) assert.equal(barangayLabel(value), label);
  const labels = BULAN_BARANGAYS.map(barangayLabel);
  assert.equal(new Set(labels).size, labels.length);
  assert.ok(getSorsogonBarangays("Bulan").every((v) => BULAN_BARANGAYS.includes(v)));
  for (const municipality of SORSOGON_MUNICIPALITIES) {
    const options = getSorsogonBarangays(municipality);
    assert.equal(new Set(options.map(barangayLabel)).size, options.length, municipality);
  }
});
