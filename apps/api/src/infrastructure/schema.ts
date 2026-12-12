import { integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const courts = pgTable('courts', {
  id: uuid().primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  venueId: uuid('venue_id').notNull(),
  name: text().notNull(),
  open: text().notNull(),
  close: text().notNull(),
  step: integer().notNull(),
  rate: integer().notNull(),
  deposit: integer().notNull(),
  unit: integer().notNull(),
  tolerance: integer().notNull(),
  version: integer().notNull().default(1),
});

export const bookings = pgTable('bookings', {
  id: uuid().primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  courtId: uuid('court_id').notNull(),
  starts: timestamp({ withTimezone: true }).notNull(),
  ends: timestamp({ withTimezone: true }).notNull(),
  originalEnd: timestamp('original_end', { withTimezone: true }).notNull(),
  status: text().notNull(),
  expires: timestamp({ withTimezone: true }),
  seriesId: uuid('series_id'),
  name: text().notNull(),
  contact: text().notNull(),
  channel: text().notNull(),
  notes: text().notNull(),
  price: integer().notNull(),
  policy: jsonb().$type<typeof courts.$inferSelect>().notNull(),
  version: integer().notNull().default(1),
});
