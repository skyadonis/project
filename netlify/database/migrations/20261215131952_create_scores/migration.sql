CREATE TABLE "scores" (
	"id" serial PRIMARY KEY,
	"name" text NOT NULL,
	"class_name" text DEFAULT '' NOT NULL,
	"correct" integer NOT NULL,
	"points" integer NOT NULL,
	"total_time" real NOT NULL,
	"best_streak" integer DEFAULT 0 NOT NULL,
	"leaves" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "scores_rank_idx" ON "scores" ("correct","total_time");