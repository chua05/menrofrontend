import { getBarangaysForLocation, getMunicipalitiesForProvince } from "./philippineLocations.js";
import { barangayLabel } from "./userTypes.js";

// Sorsogon-only address options for Registration.
// Everything comes from the existing PSGC dataset; Bulan keeps the verified
// BULAN_BARANGAYS values, which the backend validates against.
export const SORSOGON_PROVINCE = "Sorsogon";

export const SORSOGON_MUNICIPALITIES = Object.freeze(
  [...new Set(getMunicipalitiesForProvince(SORSOGON_PROVINCE).map((row) => row.name))]
    .sort((a, b) => a.localeCompare(b)),
);

const NONE = Object.freeze([]);
const barangayCache = new Map();

export function getSorsogonBarangays(municipality) {
  if (!SORSOGON_MUNICIPALITIES.includes(municipality)) return NONE;
  if (!barangayCache.has(municipality)) {
    barangayCache.set(municipality, Object.freeze(
      [...new Set(getBarangaysForLocation(SORSOGON_PROVINCE, municipality))]
        .sort((a, b) => barangayLabel(a).localeCompare(barangayLabel(b), "en", { numeric: true })),
    ));
  }
  return barangayCache.get(municipality);
}

export function isSorsogonMunicipality(municipality) {
  return SORSOGON_MUNICIPALITIES.includes(municipality);
}

export function isSorsogonBarangay(municipality, barangay) {
  return getSorsogonBarangays(municipality).includes(barangay);
}
