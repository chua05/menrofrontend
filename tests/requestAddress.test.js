import test from "node:test";
import assert from "node:assert/strict";
import {
  hydrateRequestAddress,
  requestAddressErrors,
  requestAddressPayload,
} from "../src/utils/requestAddress.js";

const supported = {
  addressProvince: "Albay", addressProvinceOther: "",
  addressMunicipality: "Legazpi City", addressMunicipalityOther: "",
  addressBarangay: "Bgy. 1 - Em's Barrio",
};
const customMunicipality = {
  ...supported, addressMunicipality: "Other", addressMunicipalityOther: "Tabaco", addressBarangay: "San Roque",
};
const customProvince = {
  ...customMunicipality, addressProvince: "Other", addressProvinceOther: "Atlantis",
};

test("supported municipality keeps the dataset barangay check", () => {
  assert.deepEqual(requestAddressErrors(supported), {});
  assert.equal(
    requestAddressErrors({ ...supported, addressBarangay: "San Roque" }).addressBarangay,
    "Select a barangay belonging to the selected municipality.",
  );
  assert.equal(requestAddressErrors({ ...supported, addressMunicipality: "" }).addressMunicipality, "Please select a municipality or city.");
});

test("municipality Other requires a typed municipality and a typed barangay", () => {
  assert.deepEqual(requestAddressErrors(customMunicipality), {});
  assert.equal(requestAddressErrors({ ...customMunicipality, addressBarangay: "   " }).addressBarangay, "Please enter your barangay.");
  assert.equal(
    requestAddressErrors({ ...customMunicipality, addressMunicipalityOther: " " }).addressMunicipalityOther,
    "Please enter a municipality or city name.",
  );
  assert.ok(requestAddressErrors({ ...customMunicipality, addressBarangay: "x".repeat(121) }).addressBarangay);
});

test("province Other requires the typed province, municipality and barangay", () => {
  assert.deepEqual(requestAddressErrors(customProvince), {});
  assert.equal(requestAddressErrors({ ...customProvince, addressProvinceOther: "" }).addressProvinceOther, "Please enter a province name.");
  assert.equal(requestAddressErrors({ ...customProvince, addressBarangay: "" }).addressBarangay, "Please enter your barangay.");
  assert.ok(requestAddressErrors({ ...customProvince, addressMunicipality: "" }).addressMunicipality);
});

test("payload keeps Other with the trimmed typed values only for custom fields", () => {
  assert.deepEqual(requestAddressPayload({ ...supported, addressBarangay: " Bgy. 1 - Em's Barrio " }), {
    addressProvince: "Albay", addressMunicipality: "Legazpi City", addressBarangay: "Bgy. 1 - Em's Barrio",
  });
  assert.deepEqual(requestAddressPayload({ ...customMunicipality, addressMunicipalityOther: " Tabaco ", addressBarangay: " San Roque " }), {
    addressProvince: "Albay", addressMunicipality: "Other", addressMunicipalityOther: "Tabaco", addressBarangay: "San Roque",
  });
  assert.deepEqual(requestAddressPayload({ ...customProvince, addressProvinceOther: " Atlantis " }), {
    addressProvince: "Other", addressProvinceOther: "Atlantis",
    addressMunicipality: "Other", addressMunicipalityOther: "Tabaco", addressBarangay: "San Roque",
  });
});

test("saved supported addresses hydrate unchanged", () => {
  assert.deepEqual(hydrateRequestAddress({ addressProvince: "Sorsogon", addressMunicipality: "Bulan" }), {
    addressProvince: "Sorsogon", addressProvinceOther: "", addressMunicipality: "Bulan", addressMunicipalityOther: "",
  });
  assert.deepEqual(hydrateRequestAddress({}), {
    addressProvince: "Sorsogon", addressProvinceOther: "", addressMunicipality: "Bulan", addressMunicipalityOther: "",
  });
});

test("saved custom addresses hydrate back into the Other fields", () => {
  assert.deepEqual(hydrateRequestAddress({ addressProvince: "Albay", addressMunicipality: "Tabaco" }), {
    addressProvince: "Albay", addressProvinceOther: "", addressMunicipality: "Other", addressMunicipalityOther: "Tabaco",
  });
  assert.deepEqual(hydrateRequestAddress({ addressProvince: "Atlantis", addressMunicipality: "Sea Town" }), {
    addressProvince: "Other", addressProvinceOther: "Atlantis", addressMunicipality: "Other", addressMunicipalityOther: "Sea Town",
  });
});
