import { pgTable, text, serial, integer, boolean, timestamp, uuid, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { relations } from "drizzle-orm";

// User profile visibility enum
export const visibilityEnum = pgEnum('visibility', ['public', 'private']);

// Users table with enhanced profile information
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").unique().notNull(),
  password: text("password").notNull(),
  displayName: text("display_name"),
  bio: text("bio"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Quizzes table with sharing settings
export const quizzes = pgTable("quizzes", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id, { onDelete: 'cascade' }).notNull(),
  title: text("title").notNull(),
  content: text("content").notNull(),
  visibility: visibilityEnum("visibility").default("private").notNull(),
  slug: text("slug").unique().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Pages table to group sections
export const pages = pgTable("pages", {
  id: serial("id").primaryKey(),
  quizId: integer("quiz_id").references(() => quizzes.id, { onDelete: 'cascade' }).notNull(),
  title: text("title").notNull(),
  orderIndex: integer("order_index").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Sections table to store quiz sections
export const sections = pgTable("sections", {
  id: serial("id").primaryKey(),
  pageId: integer("page_id").references(() => pages.id, { onDelete: 'cascade' }).notNull(),
  title: text("title").notNull(),
  content: text("content").notNull(),
  orderIndex: integer("order_index").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Quiz attempts tracking with section scores
export const quizAttempts = pgTable("quiz_attempts", {
  id: serial("id").primaryKey(),
  quizId: integer("quiz_id").references(() => quizzes.id, { onDelete: 'cascade' }).notNull(),
  userId: integer("user_id").references(() => users.id, { onDelete: 'cascade' }).notNull(),
  score: integer("score").notNull(),
  maxScore: integer("max_score").notNull(),
  pageScores: text("page_scores").notNull(), // JSON string of page scores
  sectionScores: text("section_scores").notNull(), // JSON string of section scores
  answers: text("answers").notNull(), // JSON string of answers
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Leaderboard entries for real-time scoring
export const leaderboard = pgTable("leaderboard", {
  id: serial("id").primaryKey(),
  quizId: integer("quiz_id").references(() => quizzes.id, { onDelete: 'cascade' }).notNull(),
  displayName: text("display_name").notNull(),
  score: integer("score").notNull(),
  maxScore: integer("max_score").notNull(),
  completionTime: integer("completion_time").notNull(), // Time taken in seconds
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Define relationships
export const userRelations = relations(users, ({ many }) => ({
  quizzes: many(quizzes),
  attempts: many(quizAttempts),
}));

export const quizRelations = relations(quizzes, ({ one, many }) => ({
  author: one(users, {
    fields: [quizzes.userId],
    references: [users.id],
  }),
  pages: many(pages),
  attempts: many(quizAttempts),
  leaderboardEntries: many(leaderboard),
}));

export const pageRelations = relations(pages, ({ one, many }) => ({
  quiz: one(quizzes, {
    fields: [pages.quizId],
    references: [quizzes.id],
  }),
  sections: many(sections),
}));

export const sectionRelations = relations(sections, ({ one }) => ({
  page: one(pages, {
    fields: [sections.pageId],
    references: [pages.id],
  }),
}));

export const quizAttemptRelations = relations(quizAttempts, ({ one }) => ({
  quiz: one(quizzes, {
    fields: [quizAttempts.quizId],
    references: [quizzes.id],
  }),
  user: one(users, {
    fields: [quizAttempts.userId],
    references: [users.id],
  }),
}));

export const leaderboardRelations = relations(leaderboard, ({ one }) => ({
  quiz: one(quizzes, {
    fields: [leaderboard.quizId],
    references: [quizzes.id],
  }),
}));

// Schemas for validation 
export const insertUserSchema = createInsertSchema(users);
export const selectUserSchema = createSelectSchema(users);
export const insertQuizSchema = createInsertSchema(quizzes);
export const selectQuizSchema = createSelectSchema(quizzes);
export const insertPageSchema = createInsertSchema(pages);
export const selectPageSchema = createSelectSchema(pages);
export const insertSectionSchema = createInsertSchema(sections);
export const selectSectionSchema = createSelectSchema(sections);
export const insertQuizAttemptSchema = createInsertSchema(quizAttempts);
export const selectQuizAttemptSchema = createSelectSchema(quizAttempts);
export const insertLeaderboardSchema = createInsertSchema(leaderboard);
export const selectLeaderboardSchema = createSelectSchema(leaderboard);

// Types
export type InsertUser = typeof users.$inferInsert;
export type SelectUser = typeof users.$inferSelect;
export type InsertQuiz = typeof quizzes.$inferInsert;
export type SelectQuiz = typeof quizzes.$inferSelect;
export type InsertPage = typeof pages.$inferInsert;
export type SelectPage = typeof pages.$inferSelect;
export type InsertSection = typeof sections.$inferInsert;
export type SelectSection = typeof sections.$inferSelect;
export type InsertQuizAttempt = typeof quizAttempts.$inferInsert;
export type SelectQuizAttempt = typeof quizAttempts.$inferSelect;
export type InsertLeaderboard = typeof leaderboard.$inferInsert;
export type SelectLeaderboard = typeof leaderboard.$inferSelect;