// Ported from tests/test_paths.py
const {
  normalizePath,
  matchPath,
  mostSpecific,
  compareSpecificity,
  pathKey,
  validateMockPath,
} = require("../src/paths");

test.each([
  ["users", "/users"],
  ["/users/", "/users"],
  ["//a//b/", "/a/b"],
  ["", "/"],
  ["/", "/"],
])("normalizePath(%j) -> %j", (raw, expected) => {
  expect(normalizePath(raw)).toBe(expected);
});

test("match static and params", () => {
  expect(matchPath("/users", "/users")).toEqual({});
  expect(matchPath("/users/:id", "/users/42")).toEqual({ id: "42" });
  expect(matchPath("/a/:x/c/:y", "/a/1/c/2")).toEqual({ x: "1", y: "2" });
  expect(matchPath("/users/:id", "/users")).toBeNull();
  expect(matchPath("/users/:id", "/users/1/posts")).toBeNull();
  expect(matchPath("/users", "/Users")).toBeNull();
});

test("specificity prefers static segments", () => {
  expect(mostSpecific(["/users/:id", "/users/me", "/:a/:b"])).toBe("/users/me");
  expect(compareSpecificity("/a/:x/c", "/a/:x/:y")).toBeLessThan(0);
});

test("path key ignores param names", () => {
  expect(pathKey("/users/:id")).toBe("/users/:");
  expect(pathKey("/users/:userId")).toBe("/users/:");
});

test.each(["/users?x=1", "/a b", "/users/:1abc", "/users/:", "/x/:id/:id"])("rejects bad path %j", (bad) => {
  expect(() => validateMockPath(bad)).toThrow();
});
