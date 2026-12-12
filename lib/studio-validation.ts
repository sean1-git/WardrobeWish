import { getStore, normalizeCatalogUrl } from "./stores";

export const GARMENT_STYLES = {
  top: ["tshirt", "shirt", "sweater", "hoodie"],
  bottom: ["trousers", "jeans", "shorts", "skirt"],
  outerwear: ["jacket", "coat"],
  shoes: ["sneakers", "boots", "loafers"],
} as const;

export type GarmentCategory = keyof typeof GARMENT_STYLES;
export type BodyMeasurements = { chestCm?: number; waistCm?: number; hipsCm?: number; inseamCm?: number; shoulderCm?: number };
export type GarmentSizing = {
  size: string;
  chestCm?: number;
  lengthCm?: number;
  shoulderCm?: number;
  sleeveCm?: number;
  waistCm?: number;
  hipsCm?: number;
  inseamCm?: number;
};
export type Garment = { style: string; color: string; sizing?: GarmentSizing };
export type StudioModel = {
  skinTone: string;
  hairColor: string;
  hairStyle: "short" | "bob" | "long" | "curly" | "bald";
  bodyShape: "regular" | "slim" | "broad" | "curvy";
  height: number;
  measurements?: BodyMeasurements;
};
export type StudioOutfit = {
  top: Garment;
  bottom: Garment;
  outerwear: Garment | null;
  shoes: Garment;
};

export function studioFields(value: unknown, keys: readonly string[], label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`Choose a valid ${label}.`);
  const result = value as Record<string, unknown>;
  if (Object.keys(result).some(key => !keys.includes(key))) throw new Error(`The ${label} contains an unsupported field.`);
  return result;
}

export function studioText(value: unknown, label: string, maximum: number): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > maximum || /[\u0000-\u001f\u007f-\u009f]/.test(value)) {
    throw new Error(`Enter ${label} (up to ${maximum} characters).`);
  }
  return value.trim();
}

function choice<T extends string>(value: unknown, choices: readonly T[], label: string): T {
  if (typeof value !== "string" || !choices.includes(value as T)) throw new Error(`Choose a valid ${label}.`);
  return value as T;
}

export function studioColor(value: unknown): string {
  if (typeof value !== "string" || !/^#[a-f0-9]{6}$/i.test(value)) throw new Error("Choose a valid six-digit color.");
  return value.toLowerCase();
}

const BODY_RANGES = { chestCm: [40, 200], waistCm: [40, 200], hipsCm: [40, 200], inseamCm: [35, 110], shoulderCm: [25, 70] } as const;
const GARMENT_RANGES = { chestCm: [40, 250], lengthCm: [20, 180], shoulderCm: [15, 90], sleeveCm: [0, 110], waistCm: [40, 250], hipsCm: [40, 250], inseamCm: [10, 120] } as const;

// These are user-entered centimetres, never manufacturer-verified dimensions.
// Chest, waist and hips describe circumference, not a flat garment's width.
function dimensions<T extends string>(body: Record<string, unknown>, ranges: Record<T, readonly [number, number]>): Partial<Record<T, number>> {
  const result: Partial<Record<T, number>> = {};
  for (const key of Object.keys(ranges) as T[]) {
    if (!Object.hasOwn(body, key)) continue;
    const value = body[key], [minimum, maximum] = ranges[key];
    if (typeof value !== "number" || !Number.isFinite(value) || value < minimum || value > maximum || Math.abs(value * 10 - Math.round(value * 10)) > 1e-8) {
      throw new Error(`Enter a ${key.replace(/Cm$/, "")} measurement between ${minimum} and ${maximum} cm, with at most one decimal place.`);
    }
    result[key] = Number(value.toFixed(1));
  }
  return result;
}

export function studioMeasurements(value: unknown): BodyMeasurements {
  const measurements = studioFields(value, Object.keys(BODY_RANGES), "body measurements");
  return dimensions(measurements, BODY_RANGES);
}

export function studioSizing(value: unknown): GarmentSizing {
  const sizing = studioFields(value, ["size", ...Object.keys(GARMENT_RANGES)], "garment sizing");
  return { size: studioText(sizing.size, "a clothing size", 20), ...dimensions(sizing, GARMENT_RANGES) };
}

export function studioModel(value: unknown): StudioModel {
  const model = studioFields(value, ["skinTone", "hairColor", "hairStyle", "bodyShape", "height", "measurements"], "model");
  if (typeof model.height !== "number" || !Number.isInteger(model.height) || model.height < 140 || model.height > 210) {
    throw new Error("Choose a model height between 140 and 210 cm.");
  }
  return {
    skinTone: studioColor(model.skinTone),
    hairColor: studioColor(model.hairColor),
    hairStyle: choice(model.hairStyle, ["short", "bob", "long", "curly", "bald"], "hairstyle"),
    bodyShape: choice(model.bodyShape, ["regular", "slim", "broad", "curvy"], "body shape"),
    height: model.height,
    ...(Object.hasOwn(model, "measurements") ? { measurements: studioMeasurements(model.measurements) } : {}),
  };
}

function garment(value: unknown, category: GarmentCategory): Garment {
  const item = studioFields(value, ["style", "color", "sizing"], "garment");
  return {
    style: choice<string>(item.style, GARMENT_STYLES[category], "garment style"),
    color: studioColor(item.color),
    ...(Object.hasOwn(item, "sizing") ? { sizing: studioSizing(item.sizing) } : {}),
  };
}

export function studioOutfit(value: unknown): StudioOutfit {
  const outfit = studioFields(value, ["top", "bottom", "outerwear", "shoes"], "outfit");
  return {
    top: garment(outfit.top, "top"),
    bottom: garment(outfit.bottom, "bottom"),
    outerwear: outfit.outerwear === null ? null : garment(outfit.outerwear, "outerwear"),
    shoes: garment(outfit.shoes, "shoes"),
  };
}

export function studioCatalogItem(body: Record<string, unknown>, editing = false) {
  studioFields(body, [...(editing ? ["id"] : []), "name", "category", "style", "color", "store_id", "product_url", "sizing"], "catalog item");
  const category = choice(body.category, ["top", "bottom", "outerwear", "shoes"], "clothing category");
  const storeId = studioText(body.store_id, "a store", 40);
  if (storeId !== "personal" && !getStore(storeId)) throw new Error("Choose a store from the directory.");
  return {
    name: studioText(body.name, "a clothing name", 120),
    category,
    style: choice<string>(body.style, GARMENT_STYLES[category], "garment style"),
    color: studioColor(body.color),
    store_id: storeId,
    product_url: normalizeCatalogUrl(body.product_url ?? "", storeId),
    sizing: body.sizing === undefined || body.sizing === null ? null : studioSizing(body.sizing),
  };
}
