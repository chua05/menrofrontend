function isAsciiDigit(character) {
  return character >= "0" && character <= "9";
}

function readSignedDecimal(value, start) {
  let index = start;
  if (value[index] === "-") index += 1;
  const integerStart = index;
  while (index < value.length && isAsciiDigit(value[index])) index += 1;
  if (index === integerStart) return null;
  if (value[index] === ".") {
    const decimal = index;
    index += 1;
    const fractionStart = index;
    while (index < value.length && isAsciiDigit(value[index])) index += 1;
    if (index === fractionStart) index = decimal;
  }
  return { end: index, value: value.slice(start, index) };
}

function isSignedDecimalText(value) {
  const number = readSignedDecimal(value, 0);
  return number !== null && number.end === value.length;
}

function readCoordinateTokens(value) {
  const tokens = [];
  let index = 0;
  while (index < value.length && tokens.length < 3) {
    if (value[index] !== "-" && !isAsciiDigit(value[index])) { index += 1; continue; }
    const numerator = readSignedDecimal(value, index);
    if (!numerator) { index += 1; continue; }
    let end = numerator.end;
    let slash = end;
    while (slash < value.length && value[slash].trim() === "") slash += 1;
    if (value[slash] === "/") {
      let denominatorStart = slash + 1;
      while (denominatorStart < value.length && value[denominatorStart].trim() === "") denominatorStart += 1;
      const denominator = readSignedDecimal(value, denominatorStart);
      if (denominator) {
        tokens.push(value.slice(index, denominator.end));
        index = denominator.end;
        continue;
      }
    }
    tokens.push(numerator.value);
    index = end;
  }
  return tokens;
}
export function rationalToNumber(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : NaN;
  if (Array.isArray(value) && value.length === 2) {
    const numerator = Number(value[0]);
    const denominator = Number(value[1]);
    return Number.isFinite(numerator) && Number.isFinite(denominator) && denominator !== 0 ? numerator / denominator : NaN;
  }
  if (value && typeof value === "object") {
    const numerator = Number(value.numerator ?? value.num);
    const denominator = Number(value.denominator ?? value.den);
    if (Number.isFinite(numerator) && Number.isFinite(denominator) && denominator !== 0) return numerator / denominator;
  }
  if (typeof value === "string") {
    const ratioText = value.trim();
    const separator = ratioText.indexOf("/");
    if (separator >= 0 && ratioText.indexOf("/", separator + 1) < 0) {
      const numeratorText = ratioText.slice(0, separator).trim();
      const denominatorText = ratioText.slice(separator + 1).trim();
      if (isSignedDecimalText(numeratorText) && isSignedDecimalText(denominatorText)) {
        const numerator = Number(numeratorText), denominator = Number(denominatorText);
        return denominator !== 0 ? numerator / denominator : NaN;
      }
    }
  }
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : NaN;
}

function parts(value) {
  if (Array.isArray(value) || ArrayBuffer.isView(value)) {
    const values = Array.from(value);
    // Some EXIF readers expose a single rational decimal coordinate as
    // [numerator, denominator]. Do not mistake that scalar for incomplete DMS.
    if (values.length === 2 && values.every((part) =>
      typeof part === "number" || (typeof part === "string" && !part.includes("/")))) return null;
    return values;
  }
  if (value && typeof value === "object" && (value.degrees !== undefined || value.degree !== undefined)) {
    return [value.degrees ?? value.degree, value.minutes ?? value.minute ?? 0, value.seconds ?? value.second ?? 0];
  }
  if (typeof value === "string") {
    const cleaned = value.trim().replace(/[NSEW]\s*$/i, "");
    const tokens = readCoordinateTokens(cleaned);
    if (tokens?.length >= 3) return tokens.slice(0, 3);
  }
  return null;
}

function normalizeDirection(reference) {
  let value = reference;
  if (Array.isArray(value) || ArrayBuffer.isView(value)) {
    const bytes = Array.from(value);
    value = bytes.every((entry) => Number.isInteger(entry) && entry >= 0 && entry <= 255)
      ? String.fromCharCode(...bytes)
      : bytes.join("");
  } else if (typeof value === "number" && [69, 78, 83, 87].includes(value)) {
    value = String.fromCharCode(value);
  }
  const normalized = String(value || "").replaceAll("\0", "").trim().toUpperCase();
  if (["N", "NORTH", "NORTH LATITUDE"].includes(normalized)) return "N";
  if (["S", "SOUTH", "SOUTH LATITUDE"].includes(normalized)) return "S";
  if (["E", "EAST", "EAST LONGITUDE"].includes(normalized)) return "E";
  if (["W", "WEST", "WEST LONGITUDE"].includes(normalized)) return "W";
  return normalized;
}

function coordinate(value, reference, maximum) {
  const dms = parts(value);
  let result;
  if (dms) {
    if (dms.length < 3) return { status: "unparseable", value: null };
    const [degrees, minutes, seconds] = dms.slice(0, 3).map(rationalToNumber);
    if (![degrees, minutes, seconds].every(Number.isFinite) || minutes < 0 || minutes >= 60 || seconds < 0 || seconds > 60) return { status: "unparseable", value: null };
    result = Math.abs(degrees) + minutes / 60 + seconds / 3600;
    if (degrees < 0) result *= -1;
  } else result = rationalToNumber(value);
  if (!Number.isFinite(result)) return { status: "unparseable", value: null };
  const direction = normalizeDirection(reference);
  if (["S", "W"].includes(direction)) result = -Math.abs(result);
  if (["N", "E"].includes(direction)) result = Math.abs(result);
  if (result < -maximum || result > maximum) return { status: "invalid", value: result };
  return { status: "valid", value: result };
}

function coordinateFromCandidates(candidates, reference, maximum) {
  let present = false;
  for (const candidate of candidates) {
    if (candidate == null) continue;
    present = true;
    const parsed = coordinate(candidate, reference, maximum);
    if (parsed.status === "valid" || parsed.status === "invalid") return parsed;
  }
  return { status: present ? "unparseable" : "missing", value: null };
}

export function extractGpsCoordinates(metadata = {}) {
  const gps = metadata.gps || metadata.GPS || metadata.GPSInfo || {};
  const latitude = coordinateFromCandidates(
    [metadata.latitude, metadata.GPSLatitude, gps.latitude, gps.GPSLatitude],
    metadata.GPSLatitudeRef ?? gps.GPSLatitudeRef, 90);
  const longitude = coordinateFromCandidates(
    [metadata.longitude, metadata.GPSLongitude, gps.longitude, gps.GPSLongitude],
    metadata.GPSLongitudeRef ?? gps.GPSLongitudeRef, 180);
  if (latitude.status === "missing" && longitude.status === "missing") {
    return { status: "missing", latitude: null, longitude: null };
  }
  if (latitude.status === "missing" || longitude.status === "missing") {
    return { status: "unparseable", latitude: null, longitude: null };
  }
  if (latitude.status === "invalid" || longitude.status === "invalid") return { status: "invalid", latitude: latitude.value, longitude: longitude.value };
  if (latitude.status !== "valid" || longitude.status !== "valid") return { status: "unparseable", latitude: null, longitude: null };
  return { status: "valid", latitude: latitude.value, longitude: longitude.value };
}
