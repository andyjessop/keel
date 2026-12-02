CREATE TABLE `activity_cursor` (
	`notebook_id` text PRIMARY KEY NOT NULL,
	`applied_revision` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `activity_event` (
	`event_id` text PRIMARY KEY NOT NULL,
	`notebook_id` text NOT NULL,
	`revision` integer NOT NULL,
	`kind` text NOT NULL,
	`note_id` text NOT NULL,
	`title` text NOT NULL,
	`actor_id` text NOT NULL,
	`occurred_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `activity_event_notebook_revision_idx` ON `activity_event` (`notebook_id`,`revision`);--> statement-breakpoint
CREATE TABLE `event_outbox` (
	`event_id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`notebook_id` text NOT NULL,
	`subject` text NOT NULL,
	`revision` integer NOT NULL,
	`actor_id` text NOT NULL,
	`payload` text NOT NULL,
	`occurred_at` integer NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`next_attempt_at` integer NOT NULL,
	`claim_token` text,
	`claimed_until` integer,
	`sent_at` integer,
	`last_error` text,
	`created_at` integer NOT NULL,
	CONSTRAINT "event_outbox_status" CHECK("event_outbox"."status" IN ('pending', 'sent', 'failed'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `event_outbox_notebook_revision_idx` ON `event_outbox` (`notebook_id`,`revision`);--> statement-breakpoint
CREATE INDEX `event_outbox_due_idx` ON `event_outbox` (`status`,`next_attempt_at`);--> statement-breakpoint
CREATE TABLE `event_quarantine` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`consumer` text,
	`event_id` text,
	`reason` text NOT NULL,
	`body` text NOT NULL,
	`attempts` integer NOT NULL,
	`quarantined_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `processed_event` (
	`consumer` text NOT NULL,
	`source` text NOT NULL,
	`event_id` text NOT NULL,
	`processed_at` integer NOT NULL,
	`repeats` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`consumer`, `source`, `event_id`)
);
