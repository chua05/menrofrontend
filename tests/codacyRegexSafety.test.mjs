import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const files = new Map([
  "src/utils/apiRequestUrl.js",
  "src/utils/authErrors.js",
  "src/utils/displayId.js",
  "src/utils/exifGps.js",
  "src/utils/historicalMonitoring.js",
  "src/utils/historicalPlantingRecord.js",
  "src/utils/monitoringTracking.js",
  "src/utils/photoMetadata.js",
  "src/utils/plantingReportForm.js",
  "src/utils/plantingReviewWorkflow.js",
  "src/utils/recordSearch.js",
  "src/utils/saplingRequestWorkflow.js",
  "src/utils/sampleMonitoringForm.js",
].map((path) => [path, readFileSync(new URL(`../${path}`, import.meta.url), "utf8")]));

const flaggedExpressions = [
  ["src/utils/apiRequestUrl.js", "/^[a-z][a-z\\d+.-]*:/i"],
  ["src/utils/authErrors.js", "/inactive/i"],
  ["src/utils/authErrors.js", "/verify your email/i"],
  ["src/utils/displayId.js", "CANONICAL_SUFFIX_PATTERN"],
  ["src/utils/exifGps.js", "/^-?\\d+(?:\\.\\d+)?\\s*\\/"],
  ["src/utils/exifGps.js", "cleaned.match(/-?\\d+"],
  ["src/utils/historicalMonitoring.js", "/^\\d{4}-\\d{2}-\\d{2}$/"],
  ["src/utils/historicalPlantingRecord.js", "/^\\d{4}-\\d{2}-\\d{2}$/"],
  ["src/utils/monitoringTracking.js", "/^\\d{4}-\\d{2}-\\d{2}$/"],
  ["src/utils/photoMetadata.js", "XMP_GPS_LATITUDE = /"],
  ["src/utils/photoMetadata.js", "XMP_GPS_LONGITUDE = /"],
  ["src/utils/plantingReportForm.js", "/^(?:\\+63|0)9\\d{9}$/"],
  ["src/utils/plantingReviewWorkflow.js", "/reject/i"],
  ["src/utils/plantingReviewWorkflow.js", "/return/i"],
  ["src/utils/recordSearch.js", "/^\\d{4}-\\d{2}-\\d{2}[T ]/"],
  ["src/utils/recordSearch.js", "/^\\d[\\d,]*(\\.\\d+)?$/"],
  ["src/utils/recordSearch.js", "GROUPED_NUMBER = /^"],
  ["src/utils/saplingRequestWorkflow.js", "/^zone\\s*"],
  ["src/utils/saplingRequestWorkflow.js", "/^(?:\\d+(?:\\.\\d+)?|\\.\\d+)$/"],
  ["src/utils/saplingRequestWorkflow.js", "/^(\\d{1,2}):"],
  ["src/utils/sampleMonitoringForm.js", "/^[-+]?(?:\\d+\\.?\\d*|\\.\\d+)/"],
];

test("Codacy-flagged regex sites use explicit parsers or string checks", () => {
  for (const [file, expression] of flaggedExpressions) {
    assert.equal(files.get(file).includes(expression), false, `${file} still contains ${expression}`);
  }
});
