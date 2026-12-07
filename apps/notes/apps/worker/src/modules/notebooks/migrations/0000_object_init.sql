CREATE TABLE `revocation` (
	`user_id` text PRIMARY KEY NOT NULL,
	`members_revision` integer NOT NULL,
	`revoked_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `revocation_in_progress` (
	`user_id` text PRIMARY KEY NOT NULL,
	`started_at` integer NOT NULL
);
