import assert from "node:assert/strict";
import test from "node:test";
import { filterModelsByQuery } from "./modelSearch.js";

const models = [
  { id: "1", name: "iPhone 15 Pro" },
  { id: "2", name: "iPhone 14" },
  { id: "3", name: "Galaxy S24" },
];

test("returns every model when the search is empty", () => {
  assert.equal(filterModelsByQuery(models, "  ").length, 3);
});

test("matches model names case-insensitively", () => {
  assert.deepEqual(
    filterModelsByQuery(models, "iphone 15").map((model) => model.id),
    ["1"],
  );
});

test("returns an empty list when nothing matches", () => {
  assert.deepEqual(filterModelsByQuery(models, "pixel"), []);
});
