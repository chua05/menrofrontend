const invalidUrl = () => new TypeError("Invalid MENRO API request URL.");

function isAsciiLetter(character) {
  return character >= "a" && character <= "z" || character >= "A" && character <= "Z";
}

function hasExplicitScheme(value) {
  const colon = value.indexOf(":");
  if (colon < 1 || !isAsciiLetter(value[0])) return false;
  for (let index = 1; index < colon; index += 1) {
    const character = value[index];
    if (!isAsciiLetter(character) && !(character >= "0" && character <= "9") &&
        character !== "+" && character !== "." && character !== "-") return false;
  }
  return true;
}

function validateUrlString(value) {
  // Reject characters that the URL parser might trim, discard, or treat as a slash.
  // eslint-disable-next-line no-control-regex
  if (typeof value !== "string" || !value || /[\u0000-\u0020\u007f\\#]|%(?![\da-f]{2})/i.test(value)) {
    throw invalidUrl();
  }
}

function validatePathname(pathname) {
  // Check the original path before the URL parser removes dot segments.
  if (/(?:^|\/)(?:\.|%2e){1,2}(?:\/|$)|%2f|%5c/i.test(pathname)) throw invalidUrl();
}

function parseAbsoluteUrl(value) {
  const match = /^https?:\/\/([^/?]+)([^?]*)/i.exec(value);
  if (!match || match[1].includes("@")) throw invalidUrl();
  validatePathname(match[2]);
  return new URL(value);
}

function isUnderBase(pathname, basePath) {
  return pathname === basePath || pathname.startsWith(`${basePath}/`);
}

export function resolveApiRequestUrl(path, apiBaseUrl) {
  validateUrlString(apiBaseUrl);
  validateUrlString(path);
  const base = parseAbsoluteUrl(apiBaseUrl);
  if (apiBaseUrl.includes("?") || path.startsWith("//")) throw invalidUrl();
  const basePath = base.pathname.replace(/\/+$/, "");

  let url;
  if (hasExplicitScheme(path)) {
    url = parseAbsoluteUrl(path);
  } else {
    const relativePath = path.startsWith("/") ? path : `/${path}`;
    const pathname = relativePath.split("?", 1)[0];
    validatePathname(pathname);

    if (isUnderBase(pathname, basePath)) {
      url = new URL(`${base.origin}${relativePath}`);
    } else {
      const suffix = isUnderBase(pathname, "/api") ? relativePath.slice("/api".length) : relativePath;
      url = new URL(`${base.origin}${basePath}${suffix}`);
    }
  }

  if (url.origin !== base.origin || !isUnderBase(url.pathname, basePath)) throw invalidUrl();
  return url.href;
}

export function createApiRequest(path, apiBaseUrl, options = {}, token = "") {
  const url = resolveApiRequestUrl(path, apiBaseUrl);
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const init = { ...options, headers };
  if (token) init.redirect = "error";
  return { url, init };
}
