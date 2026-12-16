import { integer, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core"

export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    password: text("password").notNull(),
    createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("users_email_unique").on(table.email)]
)

export const reports = pgTable("reports", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }),
  content: text("content"),
  wordCount: integer("word_count"),
  characterCount: integer("character_count"),
  sentenceCount: integer("sentence_count"),
  paragraphCount: integer("paragraph_count"),
  readingTime: text("reading_time"),
  keywords: text("keywords"),
  faqCount: integer("faq_count"),
  headingCount: text("heading_count"),
  bulletCount: integer("bullet_count"),
  clarityScore: integer("clarity_score"),
  semanticScore: integer("semantic_score"),
  sourceUrl: text("source_url"),
  structureScore: integer("structure_score"),
  geoScore: integer("geo_score"),
  suggestions: text("suggestions"),
  searchQuery: text("search_query"),
  geoDetails: text("geo_details"),
  createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
})

export type UserRow = typeof users.$inferSelect
export type ReportRow = typeof reports.$inferSelect
