CREATE TABLE `study_materials` (
	`id` text PRIMARY KEY NOT NULL,
	`section` text NOT NULL,
	`topic` text NOT NULL,
	`title_en` text NOT NULL,
	`data` text NOT NULL,
	`review_status` text NOT NULL,
	`status` text DEFAULT 'published' NOT NULL,
	`version` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `study_materials_topic_idx` ON `study_materials` (`topic`);--> statement-breakpoint
ALTER TABLE `question_sets` ADD `is_ai` integer DEFAULT false NOT NULL;