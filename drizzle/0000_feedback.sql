CREATE TABLE `visitor_feedback` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`received_utc` text NOT NULL,
	`category` text NOT NULL,
	`item` text NOT NULL,
	`message` text NOT NULL,
	`source` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `feedback_time` ON `visitor_feedback` (`received_utc`);