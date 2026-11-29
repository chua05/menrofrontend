import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  BULAN_BARANGAYS, REGISTRATION_MUNICIPALITY, REGISTRATION_PROVINCE, getBarangayOptions, isBarangayValidFor, userTypeField,
} from "../src/utils/userTypes.js";

const source = readFileSync(new URL("../src/pages/RegisterPage.jsx", import.meta.url), "utf8");

test("registration location constants are Sorsogon and Bulan", () => {
  assert.equal(REGISTRATION_PROVINCE, "Sorsogon");
  assert.equal(REGISTRATION_MUNICIPALITY, "Bulan");
});

test("register page defaults, renders read-only and sends the location", () => {
  assert.match(source, /province: REGISTRATION_PROVINCE/);
  assert.match(source, /municipality: REGISTRATION_MUNICIPALITY/);
  assert.match(source, /id="register-province"[^>]*readOnly/);
  assert.match(source, /<select id="register-municipality"[^>]*disabled/);
  assert.match(source, /REGISTRATION_MUNICIPALITIES\.map/);
  assert.match(source, /province: form\.province,\s*municipality: form\.municipality/);
});

test("barangay options are verified, unique, sorted and limited to Bulan", () => {
  const options = getBarangayOptions("Bulan");
  assert.equal(options.length, 63);
  assert.equal(new Set(options).size, options.length);
  assert.deepEqual(options, [...options].sort((a, b) => a.localeCompare(b)));
  assert.deepEqual(new Set(options), new Set(BULAN_BARANGAYS));
  assert.deepEqual(getBarangayOptions("Gubat"), []);
  assert.deepEqual(getBarangayOptions(""), []);
});

test("barangay validity depends on the municipality", () => {
  assert.equal(isBarangayValidFor("Bulan", "Sigad"), true);
  assert.equal(isBarangayValidFor("Bulan", "Nowhere"), false);
  assert.equal(isBarangayValidFor("Gubat", "Sigad"), false);
});

test("sector rules: barangay only for Barangay Official and Volunteer", () => {
  assert.equal(userTypeField("Barangay Official").kind, "barangay");
  assert.equal(userTypeField("Volunteer").kind, "barangay");
  for (const t of ["Organization Member", "Student / School Representative", "Government Employee", "Private Sector Representative", "Other"]) {
    assert.equal(userTypeField(t).kind, "detail");
  }
  assert.equal(userTypeField(""), null);
});

test("register page resets invalid barangay on municipality change and validates membership", () => {
  assert.match(source, /isBarangayValidFor\(/);
  assert.match(source, /getBarangayOptions\(form\.municipality\)/);
  assert.match(source, /field === "municipality"/);
});
