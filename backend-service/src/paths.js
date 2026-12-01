// Mock path handling: normalisation, validation and matching.
//
// A mock path is made of "/"-separated segments. A segment that starts with ":" is a parameter
// and matches any single non-empty segment: "/users/:id" matches "/users/42" -> { id: "42" }.

const PARAM_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
const FORBIDDEN = /[\s?#]/;

/** Split a path into its non-empty segments. */
const split = (path) => path.split("/").filter(Boolean);

const isParam = (segment) => segment.startsWith(":");

/** Canonical path: leading slash, no duplicate or trailing slashes ("users/" -> "/users"). */
function normalizePath(path) {
  return "/" + split((path ?? "").trim()).join("/");
}

/** Normalise a user-supplied mock path; throws an Error with a friendly message when invalid. */
function validateMockPath(path) {
  if (FORBIDDEN.test(path.trim())) {
    throw new Error("Path must not contain spaces, '?' or '#'. Configure only the path part.");
  }
  const normalized = normalizePath(path);
  const seen = new Set();
  for (const segment of split(normalized)) {
    if (!isParam(segment)) continue;
    const name = segment.slice(1);
    if (!PARAM_NAME.test(name)) {
      throw new Error(`Invalid path parameter '${segment}'. Use letters, digits and '_' (e.g. :userId).`);
    }
    if (seen.has(name)) throw new Error(`Path parameter '${segment}' is used more than once.`);
    seen.add(name);
  }
  return normalized;
}

/** Shape of a path with parameter names erased ("/users/:id" -> "/users/:"), to detect clashes. */
function pathKey(path) {
  return (
    "/" +
    split(path)
      .map((s) => (isParam(s) ? ":" : s))
      .join("/")
  );
}

/** Match an incoming path against a mock pattern: returns the path params, or null. */
function matchPath(pattern, actual) {
  const expected = split(pattern);
  const got = split(actual);
  if (expected.length !== got.length) return null;
  const params = {};
  for (let i = 0; i < expected.length; i++) {
    if (isParam(expected[i])) params[expected[i].slice(1)] = got[i];
    else if (expected[i] !== got[i]) return null;
  }
  return params;
}

/** Sort key: one number per segment, 0 = static, 1 = parameter. Lower is more specific. */
function specificity(path) {
  return split(path).map((s) => (isParam(s) ? 1 : 0));
}

/** Compare two specificity keys left to right (like comparing Python tuples). */
function compareSpecificity(a, b) {
  const ka = specificity(a);
  const kb = specificity(b);
  for (let i = 0; i < Math.min(ka.length, kb.length); i++) {
    if (ka[i] !== kb[i]) return ka[i] - kb[i];
  }
  return ka.length - kb.length;
}

/** The most specific of several paths (the first one wins a tie). */
function mostSpecific(items, getPath = (x) => x) {
  return items.reduce((best, item) => (compareSpecificity(getPath(item), getPath(best)) < 0 ? item : best));
}

module.exports = {
  normalizePath,
  validateMockPath,
  pathKey,
  matchPath,
  specificity,
  compareSpecificity,
  mostSpecific,
};
