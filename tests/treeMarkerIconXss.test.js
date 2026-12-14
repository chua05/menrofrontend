import test from "node:test";
import assert from "node:assert/strict";
import { installJsxHarness } from "./helpers/jsxHarness.js";

const harness = installJsxHarness();
const icons = [];
harness.L.divIcon = (options) => { icons.push(options); return options; };
const { renderTreeMarkers, TREE_PATH } = await import("../src/components/map/treeMarkerLayer.js");

function fakeElement(tagName) {
  const element = {
    tagName,
    nodeType: 1,
    children: [],
    attributes: {},
    className: "",
    style: {},
    textValue: "",
    append(...nodes) { this.children.push(...nodes); },
    setAttribute(name, value) { this.attributes[name] = String(value); },
    set textContent(value) { this.textValue = String(value); this.children = []; },
    get textContent() { return this.textValue + this.children.map((node) => node.textContent).join(""); },
  };
  return element;
}

globalThis.document.createElement = (tagName) => fakeElement(tagName);
globalThis.document.createElementNS = (_namespace, tagName) => fakeElement(tagName);

const map = {
  latLngToLayerPoint: () => ({ distanceTo: () => 0 }),
  getZoom: () => 14,
  getMaxZoom: () => 18,
  on() {},
  off() {},
  fitBounds() {},
};

const hostile = '<img src=x onerror="alert(1)">';

test("tree marker icon is a DOM tree and excludes untrusted record markup", () => {
  icons.length = 0;
  renderTreeMarkers(map, harness.L.layerGroup(), [
    { treeId: hostile, species: hostile, condition: "Healthy", latitude: 12, longitude: 123 },
    { treeId: "TREE-2", species: "Narra", condition: "Healthy", latitude: 12, longitude: 123 },
  ]);

  assert.equal(icons.length, 1);
  const icon = icons[0];
  assert.notEqual(typeof icon.html, "string", "Leaflet must receive a DOM element, not an HTML string");
  assert.equal(icon.className, "ra-tree-marker ra-tree-healthy");
  assert.deepEqual(icon.iconSize, [22, 28]);
  assert.deepEqual(icon.iconAnchor, [11, 27]);

  assert.equal(icon.html.tagName, "span");
  assert.equal(icon.html.nodeType, 1);
  assert.equal(icon.html.style.display, "block");
  assert.equal(icon.html.style.position, "relative");
  assert.equal(icon.html.style.width, "100%");
  assert.equal(icon.html.style.height, "100%");
  const [svg, count] = icon.html.children;
  assert.equal(svg.tagName, "svg");
  assert.equal(svg.attributes.viewBox, "0 0 24 30");
  assert.equal(svg.attributes["aria-hidden"], "true");
  assert.equal(svg.children[0].tagName, "path");
  assert.equal(svg.children[0].attributes.d, TREE_PATH);
  assert.equal(count.tagName, "span");
  assert.equal(count.className, "ra-tree-count");
  assert.equal(count.textContent, "2");
  assert.equal(icon.html.textContent.includes(hostile), false, "record fields must not enter the icon markup");
});
