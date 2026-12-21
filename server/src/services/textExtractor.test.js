import test from "node:test";
import assert from "node:assert/strict";
import { extractLines, preparePages } from "./textExtractor.js";

test("reconstruct split glyph runs and keep line boundaries", () => {
  assert.deepEqual(extractLines([{ str: "Bird" }, { str: "s", hasEOL: true }, { str: "fly" }]), ["Birds", "fly"]);
});

test("publisher layout keeps image positions, cleans the credit and repairs text", () => {
  const pages = preparePages([["A", "Bird", "JJoo RRoooott"], ["Published by Toothbrush Publications"],
    ["Toothbrush Stories"], ["A ,luffy blue-", "bird, well-fed."], []]);
  assert.equal(pages[0].text, "A Bird. By Jo Root.");
  assert.equal(pages[3].text, "A fluffy bluebird, well-fed.");
  assert.deepEqual(pages[4], { pageNumber: 5, text: "" });
});

test("other titles do not trigger publisher-specific repairs", () => {
  assert.equal(preparePages([["A ,ind", "end"]])[0].text, "A ,ind end");
});
