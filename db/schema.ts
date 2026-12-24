import { sqliteTable, text, integer, index } from "drizzle-orm/sqlite-core";
export const feedback = sqliteTable("visitor_feedback", {
  id: integer("id").primaryKey({autoIncrement: true}),
  received: text("received_utc").notNull(),
  category: text("category").notNull(),
  item: text("item").notNull(),
  message: text("message").notNull(),
  source: text("source").notNull(),
}, (t) => [index("feedback_time").on(t.received)]);
