import test from "node:test";
import assert from "node:assert/strict";
import { installJsxHarness } from "./helpers/jsxHarness.js";

const harness = installJsxHarness();
const { default: PlantingEvidenceMap } = await import("../src/components/PlantingEvidenceMap.jsx");
const payload = '<img src=x onerror="alert(1)">';

test("evidence map tooltip renders report fields as DOM text, not interpolated HTML", () => {
  harness.reset();
  harness.render(PlantingEvidenceMap, {
    markers: [{
      state: "verified",
      label: payload,
      latitude: 12.5,
      longitude: 123.5,
      accuracy: null,
      capturedAt: "captured-at",
      submissionId: payload,
    }],
    formatDateTime: () => payload,
  });

  const tooltip = harness.log.tooltips.find((content) => String(content?.textContent ?? content).includes("12.500000, 123.500000"));
  assert.ok(tooltip, "the evidence tooltip is present");
  assert.notEqual(typeof tooltip, "string", "Leaflet receives an element rather than an HTML string");
  assert.equal(tooltip.tagName, "DIV");
  assert.equal(tooltip.children[0].tagName, "STRONG");
  assert.equal(tooltip.children[0].textContent, payload);
  assert.ok(tooltip.textContent.includes("Verified"));
  assert.ok(tooltip.textContent.includes("12.500000, 123.500000"));
  assert.ok(tooltip.textContent.includes(`Captured ${payload}`));
  assert.ok(tooltip.textContent.includes(`Submission ${payload}`));
  assert.equal(harness.log.created.includes("IMG"), false, "untrusted fields create no HTML elements");
  assert.equal(tooltip.children.some((child) => child.tagName === "BR"), true, "line breaks preserve the tooltip layout");
});
