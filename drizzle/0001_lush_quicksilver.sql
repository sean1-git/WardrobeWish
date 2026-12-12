CREATE TABLE `email_preferences` (
	`user_id` text PRIMARY KEY NOT NULL,
	`enabled` integer DEFAULT 0 NOT NULL,
	`verified_at` integer,
	`verification_hash` text,
	`verification_expires_at` integer,
	`requested_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `price_notifications` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`item_id` text NOT NULL,
	`target_revision` integer NOT NULL,
	`title` text NOT NULL,
	`price_cents` integer NOT NULL,
	`target_cents` integer NOT NULL,
	`created_at` integer NOT NULL,
	`read_at` integer,
	`email_status` text DEFAULT 'disabled' NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`item_id`) REFERENCES `wishlist_items`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `notifications_owner_idx` ON `price_notifications` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `notification_target_unique` ON `price_notifications` (`item_id`,`target_revision`);--> statement-breakpoint
CREATE TABLE `price_observations` (
	`id` text PRIMARY KEY NOT NULL,
	`item_id` text NOT NULL,
	`price_cents` integer NOT NULL,
	`available` integer NOT NULL,
	`source` text NOT NULL,
	`observed_at` integer NOT NULL,
	FOREIGN KEY (`item_id`) REFERENCES `wishlist_items`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `price_observation_unique` ON `price_observations` (`item_id`,`observed_at`);--> statement-breakpoint
CREATE TABLE `wardrobes` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `wardrobes_owner_idx` ON `wardrobes` (`user_id`);--> statement-breakpoint
CREATE TABLE `wishlist_items` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`wardrobe_id` text NOT NULL,
	`store` text NOT NULL,
	`product_url` text NOT NULL,
	`title` text NOT NULL,
	`color` text NOT NULL,
	`size` text NOT NULL,
	`target_cents` integer NOT NULL,
	`target_revision` integer DEFAULT 1 NOT NULL,
	`current_cents` integer,
	`available` integer,
	`last_checked_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`wardrobe_id`) REFERENCES `wardrobes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `wishlist_owner_idx` ON `wishlist_items` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `wishlist_variant_unique` ON `wishlist_items` (`user_id`,`store`,`product_url`,`color`,`size`);