import { isSorsogonBarangay, isSorsogonMunicipality } from "./sorsogonAddress.js";
import { USER_TYPES } from "./userTypes.js";

// Registration only: every sector gives a Sorsogon barangay and no sector detail.
// Profile and Complete Profile keep the shared userTypeField rules.
export const REGISTRATION_BARANGAY_LABEL = "Barangay *";

export function registrationSectorFields() {
  return { barangay: true, detail: false };
}

// Changing Municipality / City clears the barangay; changing Sector keeps it.
export function nextRegistrationForm(form, field, value) {
  return {
    ...form,
    [field]: value,
    ...(field === "municipality" ? { barangay: "" } : {}),
  };
}

export function registrationAddressErrors(form) {
  const errors = {};
  if (!USER_TYPES.includes(form.userType)) errors.userType = "Please select a sector.";
  if (!isSorsogonMunicipality(form.municipality)) errors.municipality = "Please select a municipality or city.";
  // Barangay stays disabled until a municipality is chosen; the municipality error covers that case.
  else if (!form.barangay) errors.barangay = "Please select your barangay.";
  else if (!isSorsogonBarangay(form.municipality, form.barangay)) errors.barangay = "Please select a barangay in " + form.municipality + ".";
  return errors;
}
