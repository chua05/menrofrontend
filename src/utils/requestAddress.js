import {
  getBarangaysForLocation,
  getMunicipalitiesForProvince,
  getPhilippineProvinces,
} from "./philippineLocations.js";

// Requester address for Request Seedlings. A custom ("Other") municipality has
// no dataset barangays, so the requester types the barangay. The backend
// receives "Other" with the typed *Other values and stores the typed values.
const OTHER = "Other";
const CUSTOM_MAX = 120;

export function requestAddressErrors(form) {
  const errors = {};
  const text = (key) => String(form[key] ?? "").trim();
  const need = (key, message) => {
    if (!text(key)) errors[key] = message;
    else if (text(key).length > CUSTOM_MAX) errors[key] = `Use at most ${CUSTOM_MAX} characters.`;
  };
  if (!text("addressProvince")) errors.addressProvince = "Please select a province.";
  if (form.addressProvince === OTHER) need("addressProvinceOther", "Please enter a province name.");
  if (!text("addressMunicipality")) errors.addressMunicipality = "Please select a municipality or city.";
  if (form.addressMunicipality === OTHER) {
    need("addressMunicipalityOther", "Please enter a municipality or city name.");
    need("addressBarangay", "Please enter your barangay.");
  } else if (!getBarangaysForLocation(form.addressProvince, form.addressMunicipality).includes(form.addressBarangay)) {
    errors.addressBarangay = "Select a barangay belonging to the selected municipality.";
  }
  return errors;
}

export function requestAddressPayload(form) {
  return {
    addressProvince: form.addressProvince,
    ...(form.addressProvince === OTHER ? { addressProvinceOther: form.addressProvinceOther.trim() } : {}),
    addressMunicipality: form.addressMunicipality,
    ...(form.addressMunicipality === OTHER ? { addressMunicipalityOther: form.addressMunicipalityOther.trim() } : {}),
    addressBarangay: form.addressBarangay.trim(),
  };
}

// Saved requests store the typed values, so names outside the dataset are
// mapped back to "Other" for the form.
export function hydrateRequestAddress(saved) {
  const province = saved.addressProvince || "Sorsogon";
  const municipality = saved.addressMunicipality || "Bulan";
  const customProvince = province === OTHER || !getPhilippineProvinces().some((row) => row.name === province);
  const customMunicipality = customProvince || municipality === OTHER ||
    !getMunicipalitiesForProvince(province).some((row) => row.name === municipality);
  return {
    addressProvince: customProvince ? OTHER : province,
    addressProvinceOther: customProvince ? (province === OTHER ? saved.addressProvinceOther || "" : province) : "",
    addressMunicipality: customMunicipality ? OTHER : municipality,
    addressMunicipalityOther: customMunicipality
      ? (municipality === OTHER ? saved.addressMunicipalityOther || "" : municipality)
      : "",
  };
}
