import { pgTable, serial, text, integer, real, timestamp, index } from "drizzle-orm/pg-core";

export const scores = pgTable(
  "scores",
  {
    id: serial().primaryKey(),
    name: text().notNull(),
    className: text("class_name").notNull().default(""),
    correct: integer().notNull(),
    points: integer().notNull(),
    totalTime: real("total_time").notNull(),
    bestStreak: integer("best_streak").notNull().default(0),
    leaves: integer().notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("scores_rank_idx").on(t.correct, t.totalTime)],
);
