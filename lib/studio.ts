import { AuthError, readJson, requireMember, type AuthEnv } from "./auth";
import { secureResponse } from "./security";
import { studioCatalogItem, studioFields, studioModel, studioOutfit, studioText } from "./studio-validation";

const now = () => Math.floor(Date.now() / 1000);
const missing = () => new AuthError(404, "That saved piece or outfit is no longer available.");
const json = (data: unknown, status = 200) => Response.json(data, { status });

type SnapshotRow = { model_json: string; outfit_json: string };
type PresetRow = SnapshotRow & { id: string; name: string; created_at: number; updated_at: number };
type CatalogRow = { id: string; name: string; category: string; style: string; color: string; store_id: string; product_url: string; created_at: number; sizing_json: string | null };
function snapshot(row: SnapshotRow) {
  return { model: JSON.parse(row.model_json), outfit: JSON.parse(row.outfit_json) };
}

// Only validation errors become 400s. Database/runtime failures stay generic 503s.
function validate<T>(operation: () => T): T {
  try { return operation(); }
  catch (error) {
    throw new AuthError(400, error instanceof Error ? error.message : "Check your model and clothing choices.");
  }
}

async function handle(request: Request, env: AuthEnv): Promise<Response> {
  if (request.method !== "GET" && request.method !== "POST") throw new AuthError(405, "This action is not available.");
  const { db, user } = await requireMember(request, env);
  const path = new URL(request.url).pathname;

  if (request.method === "GET" && path === "/api/studio/state") {
    const results = await db.batch([
      db.prepare("SELECT model_json, outfit_json FROM studio_profiles WHERE user_id = ?").bind(user.id),
      db.prepare("SELECT id, name, category, style, color, store_id, product_url, created_at, sizing_json FROM catalog_items WHERE user_id = ? ORDER BY created_at DESC, id").bind(user.id),
      db.prepare("SELECT id, name, model_json, outfit_json, created_at, updated_at FROM outfit_presets WHERE user_id = ? ORDER BY created_at DESC, id").bind(user.id),
    ]);
    const profile = results[0].results[0] as SnapshotRow | undefined;
    return json({
      profile: profile ? snapshot(profile) : null,
      catalog: (results[1].results as CatalogRow[]).map(({ sizing_json, ...item }) => ({ ...item, sizing: sizing_json ? JSON.parse(sizing_json) : null })),
      presets: (results[2].results as PresetRow[]).map(row => ({
        id: row.id, name: row.name, ...snapshot(row), created_at: row.created_at, updated_at: row.updated_at,
      })),
    });
  }
  if (request.method !== "POST") throw new AuthError(404, "This action is not available.");
  const body = await readJson(request);

  if (path === "/api/studio/profile") {
    const value = validate(() => {
      studioFields(body, ["model", "outfit"], "profile");
      return { model: studioModel(body.model), outfit: studioOutfit(body.outfit) };
    });
    await db.prepare(`INSERT INTO studio_profiles (user_id, model_json, outfit_json, updated_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET model_json = excluded.model_json, outfit_json = excluded.outfit_json, updated_at = excluded.updated_at`)
      .bind(user.id, JSON.stringify(value.model), JSON.stringify(value.outfit), now()).run();
    return json({ ok: true });
  }

  if (path === "/api/studio/catalog" || path === "/api/studio/catalog/update") {
    const item = validate(() => studioCatalogItem(body, path.endsWith("/update")));
    if (path.endsWith("/update")) {
      const id = validate(() => studioText(body.id, "a saved piece", 80));
      const result = await db.prepare(`UPDATE catalog_items SET name = ?, category = ?, style = ?, color = ?, store_id = ?, product_url = ?, sizing_json = ?
        WHERE id = ? AND user_id = ?`).bind(item.name, item.category, item.style, item.color, item.store_id, item.product_url, item.sizing ? JSON.stringify(item.sizing) : null, id, user.id).run();
      if (!result.meta.changes) throw missing();
      return json({ ok: true });
    }
    const id = crypto.randomUUID();
    const result = await db.prepare(`INSERT INTO catalog_items (id, user_id, name, category, style, color, store_id, product_url, created_at, sizing_json)
      SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM catalog_items WHERE user_id = ?) < 200`)
      .bind(id, user.id, item.name, item.category, item.style, item.color, item.store_id, item.product_url, now(), item.sizing ? JSON.stringify(item.sizing) : null, user.id).run();
    if (!result.meta.changes) throw new AuthError(409, "You can save up to 200 pieces in your clothing catalog.");
    return json({ id }, 201);
  }

  if (path === "/api/studio/presets" || path === "/api/studio/presets/update") {
    const value = validate(() => {
      studioFields(body, [...(path.endsWith("/update") ? ["id"] : []), "name", "model", "outfit"], "outfit preset");
      return {
        name: studioText(body.name, "an outfit name", 80),
        model: JSON.stringify(studioModel(body.model)),
        outfit: JSON.stringify(studioOutfit(body.outfit)),
      };
    });
    if (path.endsWith("/update")) {
      const id = validate(() => studioText(body.id, "a saved outfit", 80));
      const result = await db.prepare("UPDATE outfit_presets SET name = ?, model_json = ?, outfit_json = ?, updated_at = ? WHERE id = ? AND user_id = ?")
        .bind(value.name, value.model, value.outfit, now(), id, user.id).run();
      if (!result.meta.changes) throw missing();
      return json({ ok: true });
    }
    const id = crypto.randomUUID(), time = now();
    const result = await db.prepare(`INSERT INTO outfit_presets (id, user_id, name, model_json, outfit_json, created_at, updated_at)
      SELECT ?, ?, ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM outfit_presets WHERE user_id = ?) < 30`)
      .bind(id, user.id, value.name, value.model, value.outfit, time, time, user.id).run();
    if (!result.meta.changes) throw new AuthError(409, "You can save up to 30 outfit presets.");
    return json({ id }, 201);
  }

  if (path === "/api/studio/catalog/delete" || path === "/api/studio/presets/delete") {
    const id = validate(() => {
      studioFields(body, ["id"], "saved item");
      return studioText(body.id, "a saved item", 80);
    });
    // Table names are fixed by the route; identifiers and ownership remain bound.
    const statement = path === "/api/studio/catalog/delete"
      ? "DELETE FROM catalog_items WHERE id = ? AND user_id = ?"
      : "DELETE FROM outfit_presets WHERE id = ? AND user_id = ?";
    const result = await db.prepare(statement).bind(id, user.id).run();
    if (!result.meta.changes) throw missing();
    return json({ ok: true });
  }

  throw new AuthError(404, "This action is not available.");
}

export async function studio(request: Request, env: AuthEnv): Promise<Response> {
  let response: Response;
  try { response = await handle(request, env); }
  catch (error) {
    response = error instanceof AuthError
      ? Response.json({ error: error.message }, { status: error.status, headers: error.retryAfter ? { "Retry-After": String(error.retryAfter) } : undefined })
      : json({ error: "Your model studio is temporarily unavailable. Please try again later." }, 503);
  }
  return secureResponse(response, request);
}
