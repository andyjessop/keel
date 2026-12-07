CREATE TABLE `attachment_receipt` (
	`actor_id` text NOT NULL,
	`operation` text NOT NULL,
	`command_id` text NOT NULL,
	`input_hash` text NOT NULL,
	`note_id` text NOT NULL,
	`attachment_id` text NOT NULL,
	`event_id` text,
	`revision` integer,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`actor_id`, `operation`, `command_id`),
	FOREIGN KEY (`actor_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`note_id`) REFERENCES `note`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `attachment` (
	`id` text PRIMARY KEY NOT NULL,
	`note_id` text NOT NULL,
	`file_name` text NOT NULL,
	`content_type` text NOT NULL,
	`size` integer NOT NULL,
	`sha256` text NOT NULL,
	`status` text NOT NULL,
	`uploader_id` text NOT NULL,
	`last_event_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	`ready_at` integer,
	FOREIGN KEY (`note_id`) REFERENCES `note`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`uploader_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "attachment_status" CHECK("attachment"."status" IN ('reserved', 'ready', 'expired')),
	CONSTRAINT "attachment_size" CHECK("attachment"."size" >= 1),
	CONSTRAINT "attachment_sha256" CHECK(length("attachment"."sha256") = 64),
	CONSTRAINT "attachment_ready_at" CHECK(("attachment"."status" = 'ready') = ("attachment"."ready_at" IS NOT NULL))
);
--> statement-breakpoint
CREATE INDEX `attachment_note_idx` ON `attachment` (`note_id`,`status`,`ready_at`);--> statement-breakpoint
CREATE INDEX `attachment_expiry_idx` ON `attachment` (`status`,`expires_at`);