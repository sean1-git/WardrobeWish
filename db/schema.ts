import { sqliteTable, text, integer, index, uniqueIndex } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  username: text("username").unique(),
  role: text("role").notNull().default("member"),
  passwordHash: text("password_hash"),
  googleSubject: text("google_subject").unique(),
  createdAt: integer("created_at").notNull(),
});

export const sessions = sqliteTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
  csrfHash: text("csrf_hash").notNull(),
  expiresAt: integer("expires_at").notNull(),
}, (table) => [index("sessions_expiry_idx").on(table.expiresAt)]);

export const rateLimits = sqliteTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  expiresAt: integer("expires_at").notNull(),
}, (table) => [index("rate_limits_expiry_idx").on(table.expiresAt)]);

export const oauthFlows = sqliteTable("oauth_flows", {
  stateHash: text("state_hash").primaryKey(),
  sessionHash: text("session_hash").notNull().references(() => sessions.tokenHash, { onDelete: "cascade" }),
  verifier: text("verifier").notNull(),
  nonceHash: text("nonce_hash").notNull(),
  expiresAt: integer("expires_at").notNull(),
}, (table) => [index("oauth_expiry_idx").on(table.expiresAt)]);

export const wardrobes = sqliteTable("wardrobes", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  createdAt: integer("created_at").notNull(),
}, (table) => [index("wardrobes_owner_idx").on(table.userId)]);

export const wishlistItems = sqliteTable("wishlist_items", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  wardrobeId: text("wardrobe_id").notNull().references(() => wardrobes.id, { onDelete: "cascade" }),
  store: text("store").notNull(),
  productUrl: text("product_url").notNull(),
  title: text("title").notNull(),
  color: text("color").notNull(),
  size: text("size").notNull(),
  targetCents: integer("target_cents").notNull(),
  targetRevision: integer("target_revision").notNull().default(1),
  currentCents: integer("current_cents"),
  available: integer("available"),
  lastCheckedAt: integer("last_checked_at"),
  createdAt: integer("created_at").notNull(),
}, (table) => [index("wishlist_owner_idx").on(table.userId), uniqueIndex("wishlist_variant_unique").on(table.userId, table.store, table.productUrl, table.color, table.size)]);

export const priceObservations = sqliteTable("price_observations", {
  id: text("id").primaryKey(),
  itemId: text("item_id").notNull().references(() => wishlistItems.id, { onDelete: "cascade" }),
  priceCents: integer("price_cents").notNull(),
  available: integer("available").notNull(),
  source: text("source").notNull(),
  observedAt: integer("observed_at").notNull(),
}, (table) => [uniqueIndex("price_observation_unique").on(table.itemId, table.observedAt)]);

export const priceNotifications = sqliteTable("price_notifications", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  itemId: text("item_id").notNull().references(() => wishlistItems.id, { onDelete: "cascade" }),
  targetRevision: integer("target_revision").notNull(),
  title: text("title").notNull(),
  priceCents: integer("price_cents").notNull(),
  targetCents: integer("target_cents").notNull(),
  createdAt: integer("created_at").notNull(),
  readAt: integer("read_at"),
  emailStatus: text("email_status").notNull().default("disabled"),
}, (table) => [index("notifications_owner_idx").on(table.userId), uniqueIndex("notification_target_unique").on(table.itemId, table.targetRevision)]);

export const emailPreferences = sqliteTable("email_preferences", {
  userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  enabled: integer("enabled").notNull().default(0),
  verifiedAt: integer("verified_at"),
  verificationHash: text("verification_hash"),
  verificationExpiresAt: integer("verification_expires_at"),
  requestedAt: integer("requested_at"),
});

export const studioProfiles = sqliteTable("studio_profiles", {
  userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  modelJson: text("model_json").notNull(),
  outfitJson: text("outfit_json").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const catalogItems = sqliteTable("catalog_items", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  category: text("category").notNull(),
  style: text("style").notNull(),
  color: text("color").notNull(),
  storeId: text("store_id").notNull(),
  productUrl: text("product_url").notNull(),
  sizingJson: text("sizing_json"),
  createdAt: integer("created_at").notNull(),
}, (table) => [index("catalog_owner_idx").on(table.userId)]);

export const outfitPresets = sqliteTable("outfit_presets", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  modelJson: text("model_json").notNull(),
  outfitJson: text("outfit_json").notNull(),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
}, (table) => [index("presets_owner_idx").on(table.userId)]);
