export function withoutObjectKey(object, key) {
  return Object.fromEntries(Object.entries(object).filter(([candidate]) => candidate !== key));
}
