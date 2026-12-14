const EMPTY_ID = "—";
function isAsciiDigit(character) {
  return character >= "0" && character <= "9";
}

function isAsciiUpperLetterOrDigit(character) {
  return character >= "A" && character <= "Z" || isAsciiDigit(character);
}

function hasOnlyDigits(value, start, end) {
  if (start >= end) return false;
  for (let index = start; index < end; index += 1) if (!isAsciiDigit(value[index])) return false;
  return true;
}

function isCanonicalSuffix(value) {
  const separator = value.indexOf("-");
  if (separator === 4 && value.length - separator - 1 >= 3 && value.indexOf("-", separator + 1) === -1 &&
      hasOnlyDigits(value, 0, separator) && hasOnlyDigits(value, separator + 1, value.length)) return true;
  if (value.length < 5 || value.length > 10) return false;
  for (const character of value) if (!isAsciiUpperLetterOrDigit(character)) return false;
  return true;
}

function hasCanonicalId(value, prefix) {
  const prefixWithSeparator = `${prefix}-`;
  const upperValue = value.toUpperCase();
  return upperValue.startsWith(prefixWithSeparator) &&
    isCanonicalSuffix(upperValue.slice(prefixWithSeparator.length));
}

function stableToken(value) {
  let hash = 2166136261;

  for (const character of String(value)) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }

  return (hash >>> 0).toString(36).toUpperCase().padStart(7, "0").slice(-7);
}

export function formatDisplayId(prefix, ...candidates) {
  const values = candidates
    .flat()
    .map((value) => String(value || "").trim())
    .filter(Boolean);

  if (values.length === 0) return EMPTY_ID;

  const normalizedPrefix = String(prefix || "REC").trim().toUpperCase();
  const canonical = values.find((value) => hasCanonicalId(value, normalizedPrefix));

  if (canonical) return canonical.toUpperCase();

  return `${normalizedPrefix}-${stableToken(values[0])}`;
}

