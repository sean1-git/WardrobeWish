CREATE TABLE `catalog_items` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`category` text NOT NULL,
	`style` text NOT NULL,
	`color` text NOT NULL,
	`store_id` text NOT NULL,
	`product_url` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `catalog_owner_idx` ON `catalog_items` (`user_id`);--> statement-breakpoint
CREATE TABLE `outfit_presets` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`model_json` text NOT NULL,
	`outfit_json` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `presets_owner_idx` ON `outfit_presets` (`user_id`);--> statement-breakpoint
CREATE TABLE `studio_profiles` (
	`user_id` text PRIMARY KEY NOT NULL,
	`model_json` text NOT NULL,
	`outfit_json` text NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
