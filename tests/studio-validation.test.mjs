import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";

// Bundle the production validation module so Node uses the same rules as the API.
const bundled = await build({ entryPoints: [fileURLToPath(new URL("../lib/studio-validation.ts", import.meta.url))], bundle: true, platform: "node", format: "esm", write: false, logLevel: "silent" });
const { studioModel, studioOutfit, studioMeasurements, studioSizing, studioCatalogItem } = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString("base64")}`);
const model = { skinTone: "#c58f6c", hairColor: "#2b211c", hairStyle: "short", bodyShape: "regular", height: 175 };
const outfit = { top: { style: "tshirt", color: "#f5f3ed" }, bottom: { style: "trousers", color: "#252525" }, outerwear: null, shoes: { style: "sneakers", color: "#f5f3ed" } };
const item = { name: "Fixture tee", category: "top", style: "tshirt", color: "#f5f3ed", store_id: "personal", product_url: "" };

test("legacy models and outfits retain their exact shape without inferred measurements", () => {
  assert.deepEqual(studioModel(model), model);
  assert.deepEqual(studioOutfit(outfit), outfit);
  assert.equal(studioCatalogItem(item).sizing, null);
  assert.equal(studioCatalogItem({ ...item, sizing: null }).sizing, null);
});

test("partial body measurements retain supplied centimetres without filling missing fields", () => {
  const measurements = { chestCm: 98.5, inseamCm: 80.1 };
  assert.deepEqual(studioModel({ ...model, measurements }), { ...model, measurements });
  assert.deepEqual(studioMeasurements({}), {});
  assert.equal(Object.hasOwn(studioMeasurements(measurements), "waistCm"), false);
});

test("a size label alone never invents garment dimensions or a verified source", () => {
  assert.deepEqual(studioSizing({ size: " L " }), { size: "L" });
  const sized = { ...outfit, top: { ...outfit.top, sizing: { size: "L" } } };
  assert.deepEqual(studioOutfit(sized), sized);
  assert.deepEqual(studioCatalogItem({ ...item, sizing: { size: "L" } }).sizing, { size: "L" });
  assert.throws(() => studioSizing({ size: "L", verified: true }));
  assert.throws(() => studioSizing({ size: "L", source: "manufacturer" }));
});

test("user-entered garment measurements survive validation without changing their meaning", () => {
  // Synthetic hand-entered values, not measurements of any retailer's product.
  const sizing = { size: "Large", chestCm: 112.5, lengthCm: 72.4, shoulderCm: 47.1, sleeveCm: 22.5, waistCm: 108, hipsCm: 112, inseamCm: 80 };
  assert.deepEqual(studioSizing(sizing), sizing);
  assert.deepEqual(studioCatalogItem({ ...item, sizing }).sizing, sizing);
});

test("body ranges include their documented limits and reject values outside them", () => {
  for (const [key, minimum, maximum] of [["chestCm", 40, 200], ["waistCm", 40, 200], ["hipsCm", 40, 200], ["inseamCm", 35, 110], ["shoulderCm", 25, 70]]) {
    for (const value of [minimum, maximum]) assert.equal(studioMeasurements({ [key]: value })[key], value);
    for (const value of [minimum - 0.1, maximum + 0.1]) assert.throws(() => studioMeasurements({ [key]: value }));
  }
});

test("garment ranges include their limits and reject out-of-range measurements", () => {
  for (const [key, minimum, maximum] of [["chestCm", 40, 250], ["waistCm", 40, 250], ["hipsCm", 40, 250], ["lengthCm", 20, 180], ["shoulderCm", 15, 90], ["sleeveCm", 0, 110], ["inseamCm", 10, 120]]) {
    for (const value of [minimum, maximum]) assert.equal(studioSizing({ size: "L", [key]: value })[key], value);
    for (const value of [minimum - 0.1, maximum + 0.1]) assert.throws(() => studioSizing({ size: "L", [key]: value }));
  }
});

test("measurements require finite numeric centimetres with at most one decimal place", () => {
  for (const value of ["98.5", null, undefined, true, [], {}, NaN, Infinity, -Infinity, 98.55]) {
    assert.throws(() => studioMeasurements({ chestCm: value }));
    assert.throws(() => studioSizing({ size: "L", chestCm: value }));
  }
  assert.equal(studioMeasurements({ chestCm: 98.1 }).chestCm, 98.1);
});

test("sizing and body measurement objects reject unsupported fields and invalid shapes", () => {
  for (const value of [null, undefined, [], "98 cm", 98]) {
    assert.throws(() => studioMeasurements(value));
    assert.throws(() => studioSizing(value));
  }
  assert.throws(() => studioMeasurements({ chestInches: 38 }));
  assert.throws(() => studioSizing({ size: "L", flatChestWidthCm: 56 }));
  assert.throws(() => studioModel({ ...model, measurements: null }));
  assert.throws(() => studioOutfit({ ...outfit, top: { ...outfit.top, sizing: null } }));
});

test("a sizing object requires a short readable size label", () => {
  for (const size of [undefined, null, 42, "", "  ", "x".repeat(21), "L\n", "L\u0085"]) {
    assert.throws(() => studioSizing({ size }));
  }
  assert.throws(() => studioSizing({ chestCm: 110 }));
  assert.deepEqual(studioSizing({ size: "One size" }), { size: "One size" });
});
