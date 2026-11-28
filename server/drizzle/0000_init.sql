CREATE TABLE "announcements" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"body" text,
	"link" text,
	"publish_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "concept_cards" (
	"id" text PRIMARY KEY NOT NULL,
	"section" text NOT NULL,
	"topic" text NOT NULL,
	"title_hash" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"content_hash" text,
	"status" text DEFAULT 'published' NOT NULL,
	"origin" text DEFAULT 'authored' NOT NULL,
	"data" jsonb NOT NULL,
	"generation_slot" text,
	"generation_run_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content_reports" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"question_id" text NOT NULL,
	"reason" text NOT NULL,
	"note" text,
	"app_version" text,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "devices" (
	"token" text PRIMARY KEY NOT NULL,
	"platform" text NOT NULL,
	"app_version" text,
	"enabled" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "exam_profiles" (
	"id" text PRIMARY KEY NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"content_hash" text,
	"data" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "generation_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_key" text NOT NULL,
	"trigger" text NOT NULL,
	"plan" jsonb NOT NULL,
	"status" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"stats" jsonb,
	"error" text,
	"log" jsonb DEFAULT '[]'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "news_items" (
	"id" text PRIMARY KEY NOT NULL,
	"url" text NOT NULL,
	"title" text NOT NULL,
	"summary" text,
	"source" text NOT NULL,
	"published_at" timestamp with time zone,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	"used_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "question_sets" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"kind" text NOT NULL,
	"section" text,
	"exam" text,
	"year" integer,
	"level" text,
	"shift" integer,
	"exam_profile_id" text,
	"duration_min" integer,
	"question_count" integer NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"content_hash" text,
	"status" text DEFAULT 'draft' NOT NULL,
	"release_at" timestamp with time zone DEFAULT now() NOT NULL,
	"origin" text DEFAULT 'authored' NOT NULL,
	"generation_slot" text,
	"generation_run_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "questions" (
	"id" text PRIMARY KEY NOT NULL,
	"set_id" text NOT NULL,
	"position" integer NOT NULL,
	"section" text NOT NULL,
	"topic" text NOT NULL,
	"subtopic" text,
	"difficulty" text,
	"question" jsonb NOT NULL,
	"passage" jsonb,
	"match" jsonb,
	"options" jsonb NOT NULL,
	"correct_key" text NOT NULL,
	"explanation" jsonb,
	"source" text,
	"law_version_note" text,
	"review_status" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"stem_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "study_materials" (
	"id" text PRIMARY KEY NOT NULL,
	"section" text NOT NULL,
	"topic" text NOT NULL,
	"title_hash" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"content_hash" text,
	"status" text DEFAULT 'published' NOT NULL,
	"origin" text DEFAULT 'authored' NOT NULL,
	"data" jsonb NOT NULL,
	"generation_slot" text,
	"generation_run_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_set_id_question_sets_id_fk" FOREIGN KEY ("set_id") REFERENCES "public"."question_sets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "concept_cards_topic_idx" ON "concept_cards" USING btree ("topic","status");--> statement-breakpoint
CREATE UNIQUE INDEX "concept_cards_slot_idx" ON "concept_cards" USING btree ("generation_slot");--> statement-breakpoint
CREATE INDEX "content_reports_status_idx" ON "content_reports" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "generation_runs_started_idx" ON "generation_runs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "generation_runs_plan_idx" ON "generation_runs" USING btree ("plan_key");--> statement-breakpoint
CREATE INDEX "news_items_published_idx" ON "news_items" USING btree ("published_at");--> statement-breakpoint
CREATE INDEX "question_sets_visible_idx" ON "question_sets" USING btree ("status","release_at");--> statement-breakpoint
CREATE UNIQUE INDEX "question_sets_slot_idx" ON "question_sets" USING btree ("generation_slot");--> statement-breakpoint
CREATE INDEX "questions_set_idx" ON "questions" USING btree ("set_id","position");--> statement-breakpoint
CREATE INDEX "questions_topic_idx" ON "questions" USING btree ("section","topic");--> statement-breakpoint
CREATE INDEX "questions_stem_idx" ON "questions" USING btree ("stem_hash");--> statement-breakpoint
CREATE INDEX "study_materials_topic_idx" ON "study_materials" USING btree ("topic","status");--> statement-breakpoint
CREATE UNIQUE INDEX "study_materials_slot_idx" ON "study_materials" USING btree ("generation_slot");