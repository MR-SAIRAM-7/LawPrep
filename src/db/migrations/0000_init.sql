CREATE TABLE `announcements` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`body` text,
	`link` text,
	`publish_at` integer NOT NULL,
	`expires_at` integer
);
--> statement-breakpoint
CREATE TABLE `app_meta` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`set_id` text,
	`mode` text NOT NULL,
	`title` text NOT NULL,
	`question_ids` text NOT NULL,
	`exam_profile_id` text,
	`started_at` integer NOT NULL,
	`deadline_at` integer,
	`duration_ms` integer,
	`finished_at` integer,
	`status` text NOT NULL,
	`is_first_attempt` integer NOT NULL,
	`current_index` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `attempts_status_idx` ON `attempts` (`status`);--> statement-breakpoint
CREATE INDEX `attempts_set_idx` ON `attempts` (`set_id`);--> statement-breakpoint
CREATE TABLE `badge_awards` (
	`key` text PRIMARY KEY NOT NULL,
	`badge_id` text NOT NULL,
	`awarded_at` integer NOT NULL,
	`rule_version` integer NOT NULL,
	`evidence` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `card_progress` (
	`card_id` text PRIMARY KEY NOT NULL,
	`status` text NOT NULL,
	`familiarity` text,
	`read_at` integer,
	`checked_at` integer,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `card_question_links` (
	`card_id` text NOT NULL,
	`question_id` text NOT NULL,
	`role` text NOT NULL,
	PRIMARY KEY(`card_id`, `question_id`, `role`)
);
--> statement-breakpoint
CREATE INDEX `card_links_question_idx` ON `card_question_links` (`question_id`);--> statement-breakpoint
CREATE TABLE `concept_cards` (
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
CREATE INDEX `concept_cards_topic_idx` ON `concept_cards` (`topic`);--> statement-breakpoint
CREATE TABLE `daily_activity` (
	`day` text PRIMARY KEY NOT NULL,
	`practice_answered` integer DEFAULT 0 NOT NULL,
	`revision_done` integer DEFAULT 0 NOT NULL,
	`challenge_done` integer DEFAULT false NOT NULL,
	`meaningful` integer DEFAULT false NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `daily_challenges` (
	`day` text PRIMARY KEY NOT NULL,
	`question_ids` text NOT NULL,
	`attempt_id` text,
	`completed_at` integer
);
--> statement-breakpoint
CREATE TABLE `exam_profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`data` text NOT NULL,
	`version` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `question_meta` (
	`question_id` text PRIMARY KEY NOT NULL,
	`bookmarked` integer DEFAULT false NOT NULL,
	`note` text,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `question_sets` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`kind` text NOT NULL,
	`section` text,
	`exam` text,
	`year` integer,
	`level` text,
	`shift` integer,
	`exam_profile_id` text,
	`duration_min` integer,
	`question_count` integer NOT NULL,
	`version` integer NOT NULL,
	`status` text NOT NULL,
	`release_at` integer NOT NULL,
	`is_sample` integer DEFAULT false NOT NULL,
	`synced_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `question_sets_kind_idx` ON `question_sets` (`kind`,`status`);--> statement-breakpoint
CREATE TABLE `questions` (
	`id` text PRIMARY KEY NOT NULL,
	`set_id` text NOT NULL,
	`position` integer NOT NULL,
	`section` text NOT NULL,
	`topic` text NOT NULL,
	`subtopic` text,
	`difficulty` text,
	`question` text NOT NULL,
	`options` text NOT NULL,
	`correct_key` text NOT NULL,
	`explanation` text,
	`source` text,
	`law_version_note` text,
	`review_status` text NOT NULL,
	`version` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `questions_set_idx` ON `questions` (`set_id`,`position`);--> statement-breakpoint
CREATE INDEX `questions_topic_idx` ON `questions` (`section`,`topic`);--> statement-breakpoint
CREATE TABLE `responses` (
	`attempt_id` text NOT NULL,
	`question_id` text NOT NULL,
	`position` integer NOT NULL,
	`selected_key` text,
	`key_at_answer` text,
	`confidence` text,
	`time_spent_ms` integer DEFAULT 0 NOT NULL,
	`flagged` integer DEFAULT false NOT NULL,
	`visited` integer DEFAULT false NOT NULL,
	`error_tag` text,
	`answered_at` integer,
	`updated_at` integer NOT NULL,
	`first_exposure` integer DEFAULT false NOT NULL,
	PRIMARY KEY(`attempt_id`, `question_id`)
);
--> statement-breakpoint
CREATE INDEX `responses_question_idx` ON `responses` (`question_id`);--> statement-breakpoint
CREATE TABLE `revision_items` (
	`question_id` text PRIMARY KEY NOT NULL,
	`box` integer NOT NULL,
	`due_day` text NOT NULL,
	`status` text NOT NULL,
	`origin` text NOT NULL,
	`created_day` text NOT NULL,
	`last_reviewed_day` text,
	`lapses` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `revision_due_idx` ON `revision_items` (`status`,`due_day`);--> statement-breakpoint
CREATE TABLE `xp_events` (
	`key` text PRIMARY KEY NOT NULL,
	`amount` integer NOT NULL,
	`base_amount` integer NOT NULL,
	`category` text NOT NULL,
	`day` text NOT NULL,
	`at` integer NOT NULL,
	`rule_version` integer NOT NULL,
	`reason` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `xp_day_idx` ON `xp_events` (`day`);