export const USER_TYPES = [
  "Barangay Official",
  "Volunteer",
  "Organization Member",
  "Student / School Representative",
  "Government Employee",
  "Private Sector Representative",
  "Other",
];

export const BULAN_BARANGAYS = [
  "A.Bonifacio", "AbadSantos", "Aguinaldo", "Antipolo", "Beguin",
  "BenignoS.Aquino", "Bical", "Bonga", "Butag", "Cadandanan",
  "Calomagon", "Calpi", "Cocok-Cabitan", "Daganas", "Danao", "Dolos",
  "E.Quirino", "Fabrica", "G.DelPilar", "Gate", "Inararan", "J.Gerona",
  "J.P.Laurel", "Jamorawon", "Lajong", "Libertad", "M.Roxas",
  "Magsaysay", "Managanaga", "Marinab", "Montecalvario", "N.Roque",
  "Namo", "Nasuje", "Obrero", "Osmeña", "Otavi", "PadreDiaz", "Palale",
  "Quezon", "R.Gerona", "Recto", "Sagrada", "SanFrancisco", "SanIsidro",
  "SanJuanBag-O", "SanJuanDaan", "SanRafael", "SanRamon", "SanVicente",
  "SantaRemedios", "SantaTeresita", "Sigad", "Somagongsong", "Taromata",
  "ZoneIIIPoblacion", "ZoneIIPoblacion", "ZoneIPoblacion",
  "ZoneIVPoblacion", "ZoneVIIIPoblacion", "ZoneVIIPoblacion",
  "ZoneVIPoblacion", "ZoneVPoblacion",
];

export const REGISTRATION_PROVINCE = "Sorsogon";
export const REGISTRATION_MUNICIPALITY = "Bulan";

export const REGISTRATION_MUNICIPALITIES = [REGISTRATION_MUNICIPALITY];

const ROMAN_ZONE = /^Zone([IVX]+)Poblacion$/;

// Display only: the stored/submitted value stays the exact dataset string.
export function barangayLabel(value) {
  const zone = ROMAN_ZONE.exec(value);
  if (zone) return `Zone ${zone[1]} Poblacion`;
  if (value === "SanJuanBag-O") return "San Juan Bag-o";
  return String(value)
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\.(?=[A-Z])/g, ". ")
    .replace(/\s+/g, " ")
    .trim();
}

const sortedBarangays = [...new Set(BULAN_BARANGAYS)].sort((a, b) =>
  barangayLabel(a).localeCompare(barangayLabel(b), "en", { numeric: true }));

const BARANGAYS_BY_MUNICIPALITY = {
  [REGISTRATION_MUNICIPALITY]: sortedBarangays,
};

export function getBarangayOptions(municipality) {
  return BARANGAYS_BY_MUNICIPALITY[municipality] || [];
}

export function isBarangayValidFor(municipality, barangay) {
  return getBarangayOptions(municipality).includes(barangay);
}

export function userTypeField(userType) {
  if (["Barangay Official", "Volunteer"].includes(userType)) {
    return { kind: "barangay", label: "Barangay *", error: "Please select your barangay." };
  }
  const fields = {
    "Organization Member": ["Organization Name *", "Please enter your organization name."],
    "Student / School Representative": ["School / Institution Name *", "Please enter your school or institution name."],
    "Government Employee": ["Office Name *", "Please enter your office name."],
    "Private Sector Representative": ["Company / Organization Name *", "Please enter your company or organization name."],
    Other: ["Please Specify *", "Please specify your sector."],
  };
  const selected = fields[userType];
  return selected ? { kind: "detail", label: selected[0], error: selected[1] } : null;
}
