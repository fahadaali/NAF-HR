ALTER TABLE `card_categories` ADD `print_design_key` text;--> statement-breakpoint
ALTER TABLE `card_categories` ADD `print_design_logo` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `card_categories` ADD `apple_strip_key` text;--> statement-breakpoint
ALTER TABLE `card_categories` ADD `google_hero_key` text;