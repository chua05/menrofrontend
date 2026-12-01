import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { USER_TYPES, userTypeField } from "../src/utils/userTypes.js";
import { getSorsogonBarangays } from "../src/utils/sorsogonAddress.js";
import {
  REGISTRATION_BARANGAY_LABEL, nextRegistrationForm, registrationAddressErrors, registrationSectorFields,
} from "../src/utils/registrationForm.js";

const source = readFileSync(new URL("../src/pages/RegisterPage.jsx", import.meta.url), "utf8");
const grid = source.match(/<div className="register-form-grid">[\s\S]*?id="register-password"/)[0];
const blank = { userType: "", userTypeDetail: "", barangay: "", province: "Sorsogon", municipality: "" };

test("every sector shows the barangay field and no sector detail field", () => {
  assert.equal(USER_TYPES.length, 7);
  for (const userType of USER_TYPES) {
    assert.deepEqual(registrationSectorFields(userType), { barangay: true, detail: false }, userType);
  }
  assert.deepEqual(registrationSectorFields(""), { barangay: true, detail: false });
  assert.equal(REGISTRATION_BARANGAY_LABEL, "Barangay *");
});

test("the shared userTypeField helper used by Profile pages is unchanged", () => {
  assert.equal(userTypeField("Volunteer").kind, "barangay");
  assert.equal(userTypeField("Student / School Representative").label, "School / Institution Name *");
  assert.equal(userTypeField("Other").kind, "detail");
});

test("changing sector keeps the selected barangay and municipality", () => {
  let form = { ...blank, municipality: "Gubat", barangay: "Bentuco", userType: "Volunteer" };
  for (const userType of USER_TYPES) {
    form = nextRegistrationForm(form, "userType", userType);
    assert.equal(form.userType, userType);
    assert.equal(form.barangay, "Bentuco");
    assert.equal(form.municipality, "Gubat");
  }
});

test("changing municipality clears the barangay; other fields only set themselves", () => {
  const form = { ...blank, userType: "Other", municipality: "Gubat", barangay: "Bentuco" };
  assert.deepEqual(nextRegistrationForm(form, "municipality", "Bulan"), { ...form, municipality: "Bulan", barangay: "" });
  assert.deepEqual(nextRegistrationForm(form, "barangay", "Bulacao"), { ...form, barangay: "Bulacao" });
  assert.deepEqual(nextRegistrationForm(form, "fullName", "Ana"), { ...form, fullName: "Ana" });
  assert.equal(form.barangay, "Bentuco", "the previous form is not mutated");
});

test("validation requires a barangay of the municipality for every sector and never a detail", () => {
  const [validBarangay] = getSorsogonBarangays("Gubat");
  for (const userType of USER_TYPES) {
    const form = { ...blank, userType, municipality: "Gubat" };
    assert.deepEqual(registrationAddressErrors({ ...form, barangay: validBarangay }), {}, userType);
    assert.deepEqual(registrationAddressErrors({ ...form, barangay: "" }), { barangay: "Please select your barangay." });
    assert.deepEqual(registrationAddressErrors({ ...form, barangay: "Bibincahan" }), { barangay: "Please select a barangay in Gubat." });
  }
  assert.deepEqual(registrationAddressErrors(blank), {
    userType: "Please select a sector.", municipality: "Please select a municipality or city.",
  });
  assert.deepEqual(registrationAddressErrors({ ...blank, userType: "Other", municipality: "Tabaco", barangay: "x" }), {
    municipality: "Please select a municipality or city.",
  });
});

test("the register page always renders the barangay select and no sector detail input", () => {
  assert.doesNotMatch(source, /userTypeField|conditionalField|register-user-type-detail|userTypeDetail/);
  for (const label of ["School / Institution Name", "Organization Name", "Office Name", "Company / Organization Name", "Please Specify"]) {
    assert.ok(!source.includes(label), label);
  }
  assert.match(source, /from "\.\.\/utils\/registrationForm"/);
  assert.match(source, /nextRegistrationForm\(prev, field, e\.target\.value\)/);
  assert.match(source, /registrationAddressErrors\(form\)/);
  assert.match(grid, /<div className="register-full-width"><Field label=\{REGISTRATION_BARANGAY_LABEL\} htmlFor="register-barangay" error=\{errors\.barangay\}><select id="register-barangay"/);
});

test("the barangay sits directly below Province and Municipality / City", () => {
  const province = grid.indexOf('id="register-province"');
  const municipality = grid.indexOf('id="register-municipality"');
  const barangay = grid.indexOf('id="register-barangay"');
  const password = grid.indexOf('id="register-password"');
  assert.ok(province > 0 && province < municipality && municipality < barangay && barangay < password);
  const between = grid.slice(grid.indexOf("</Field>", municipality), grid.indexOf("<div className=\"register-full-width\"><Field label={REGISTRATION_BARANGAY_LABEL}"));
  assert.match(between, /^<\/Field>\s*$/, "nothing renders between Municipality / City and Barangay");
  const afterBarangay = grid.slice(barangay, grid.indexOf('label="Password"'));
  assert.match(afterBarangay, /<\/select><\/Field><\/div>\s*<Field\s*$/);
  assert.doesNotMatch(afterBarangay, /<input|register-full-width/, "no field takes the old detail slot");
});

test("the register request sends the address and no sector detail", () => {
  const body = source.match(/body: JSON\.stringify\(\{[\s\S]*?\}\),/)[0];
  assert.match(body, /userType: form\.userType,\s*barangay: form\.barangay,\s*province: form\.province,\s*municipality: form\.municipality,/);
  assert.doesNotMatch(body, /userTypeDetail/);
});
