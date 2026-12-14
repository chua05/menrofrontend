import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parsePhotoMetadata } from "../src/utils/photoMetadata.js";

const source = readFileSync(new URL("../src/utils/photoMetadata.js", import.meta.url), "utf8");
const encoder = new TextEncoder();
const bytes = (...parts) => Uint8Array.from(parts.flatMap((part) => Array.from(part)));
const ascii = (value) => encoder.encode(value);
const u32be = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];

function jpegWithXmp(xmp) {
  const header = ascii("http://ns.adobe.com/xap/1.0/\0");
  const payload = bytes(header, ascii(xmp));
  const length = payload.length + 2;
  return bytes([0xff, 0xd8], [0xff, 0xe1, length >> 8, length & 255], payload, [0xff, 0xd9]);
}

test("uses fixed expressions for XMP GPS fields and fixed parser dispatch", () => {
  assert.doesNotMatch(source, /\bnew\s+RegExp\s*\(/);
  assert.doesNotMatch(source, /\}\s*\[\s*container\s*\]\s*\(\s*bytes\s*\)/);
});

test("keeps parsing supported GPS coordinates from XMP metadata", () => {
  const jpeg = jpegWithXmp('<rdf:Description exif:GPSLatitude="12,34.5N" exif:GPSLongitude="123,45.25E"/>');
  const result = parsePhotoMetadata(jpeg);
  assert.equal(result.container, "jpeg");
  assert.equal(result.gps.status, "valid");
  assert.ok(Math.abs(result.gps.latitude - (12 + 34.5 / 60)) < 1e-10);
  assert.ok(Math.abs(result.gps.longitude - (123 + 45.25 / 60)) < 1e-10);
});

test("routes JPEG, PNG, WebP, and HEIC through their supported parsers", () => {
  const png = bytes([0x89], ascii("PNG"), [13, 10, 26, 10], u32be(0), ascii("IEND"), [0, 0, 0, 0]);
  const webp = bytes(ascii("RIFF"), u32be(4), ascii("WEBP"));
  const heic = bytes(
    u32be(20), ascii("ftyp"), ascii("heic"), u32be(0), ascii("mif1"),
    u32be(12), ascii("meta"), [0, 0, 0, 0],
  );
  const fixtures = [
    ["jpeg", bytes([0xff, 0xd8, 0xff, 0xd9])],
    ["png", png],
    ["webp", webp],
    ["heic", heic],
  ];
  for (const [expected, fixture] of fixtures) {
    const result = parsePhotoMetadata(fixture);
    assert.equal(result.container, expected, expected);
    assert.equal(result.metadataStatus, "none", expected);
  }
});

test('preserves case-sensitive XMP GPS direction parsing', () => {
  const jpeg = jpegWithXmp('<rdf:Description exif:GPSLatitude="12,34.5n" exif:GPSLongitude="123,45.25e"/>');
  assert.notEqual(parsePhotoMetadata(jpeg).gps.status, 'valid');
});
