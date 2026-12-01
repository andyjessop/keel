CREATE TABLE `notebook_command_receipt` (
	`actor_id` text NOT NULL,
	`operation` text NOT NULL,
	`command_id` text NOT NULL,
	`input_hash` text NOT NULL,
	`notebook_id` text NOT NULL,
	`event_id` text NOT NULL,
	`revision` integer NOT NULL,
	`members_revision` integer NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`actor_id`, `operation`, `command_id`),
	FOREIGN KEY (`actor_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`notebook_id`) REFERENCES `notebook`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
-- Nothing references notebook_member, so it can be rebuilt (SQLite cannot change a CHECK in place) without touching foreign keys.
CREATE TABLE `__new_notebook_member` (
	`notebook_id` text NOT NULL,
	`user_id` text NOT NULL,
	`role` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`notebook_id`, `user_id`),
	FOREIGN KEY (`notebook_id`) REFERENCES `notebook`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "notebook_member_role" CHECK("__new_notebook_member"."role" IN ('owner', 'member'))
);
--> statement-breakpoint
INSERT INTO `__new_notebook_member`("notebook_id", "user_id", "role", "created_at") SELECT "notebook_id", "user_id", "role", "created_at" FROM `notebook_member`;--> statement-breakpoint
DROP TABLE `notebook_member`;--> statement-breakpoint
ALTER TABLE `__new_notebook_member` RENAME TO `notebook_member`;--> statement-breakpoint
CREATE INDEX `notebook_member_user_idx` ON `notebook_member` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `notebook_member_owner_idx` ON `notebook_member` (`notebook_id`) WHERE "notebook_member"."role" = 'owner';--> statement-breakpoint
ALTER TABLE `notebook` ADD `name` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `notebook` ADD `revision` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `notebook` ADD `members_revision` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `notebook` ADD `last_event_id` text DEFAULT '' NOT NULL;
--> statement-breakpoint
-- Notebooks that existed before this migration are personal ones: name them after their owner, as new ones are.
UPDATE `notebook` SET `name` = COALESCE((SELECT `user`.`name` || '''s notes' FROM `notebook_member` JOIN `user` ON `user`.`id` = `notebook_member`.`user_id` WHERE `notebook_member`.`notebook_id` = `notebook`.`id` AND `notebook_member`.`role` = 'owner'), 'Notes');
