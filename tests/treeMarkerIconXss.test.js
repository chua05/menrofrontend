import test from "node:test";
import assert from "node:assert/strict";
import { installJsxHarness } from "./helpers/jsxHarness.js";

const harness = installJsxHarness();
const icons = [];
harness.L.divIcon = (options) => { icons.push(options); return options; };
const markers = [];
harness.L.marker = (_coordinates, options) => {
  const element = fakeElement("div");
  let onAdd;
  const marker = {
    once(event, callback) { if (event === "add") onAdd = callback; return marker; },
    getElement() { return element; },
    bindPopup() { return marker; },
    on() { return marker; },
    addTo() { onAdd?.(); return marker; },
  };
  markers.push({ options, element });
  return marker;
};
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
  markers.length = 0;
  renderTreeMarkers(map, harness.L.layerGroup(), [
    { treeId: hostile, species: hostile, condition: "Healthy", latitude: 12, longitude: 123 },
    { treeId: "TREE-2", species: "Narra", condition: "Healthy", latitude: 12, longitude: 123 },
  ]);

  assert.equal(icons.length, 1);
  const icon = icons[0];
  assert.equal(icon.html, "", "Leaflet receives only fixed, empty HTML");
  assert.equal(icon.className, "ra-tree-marker ra-tree-healthy");
  assert.deepEqual(icon.iconSize, [22, 28]);
  assert.deepEqual(icon.iconAnchor, [11, 27]);

  const iconElement = markers[0].element;
  assert.equal(markers[0].options.icon, icon);
  const content = iconElement.children[0];
  assert.equal(content.tagName, "span");
  assert.equal(content.style.display, "block");
  assert.equal(content.style.position, "relative");
  assert.equal(content.style.width, "100%");
  assert.equal(content.style.height, "100%");
  const [svg, count] = content.children;
  assert.equal(svg.tagName, "svg");
  assert.equal(svg.attributes.viewBox, "0 0 24 30");
  assert.equal(svg.attributes["aria-hidden"], "true");
  assert.equal(svg.children[0].tagName, "path");
  assert.equal(svg.children[0].attributes.d, TREE_PATH);
  assert.equal(count.tagName, "span");
  assert.equal(count.className, "ra-tree-count");
  assert.equal(count.textContent, "2");
  assert.equal(content.textContent.includes(hostile), false, "record fields must not enter the icon markup");
});
