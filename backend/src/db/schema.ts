import { boolean, date, integer, pgTable, serial, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

export const plans = pgTable('plans', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  // Pesos enteros.
  price: integer('price').notNull(),
  durationDays: integer('duration_days').notNull(),
  isActive: boolean('is_active').notNull().default(true),
});

export const students = pgTable('students', {
  id: serial('id').primaryKey(),
  firstName: text('first_name').notNull(),
  lastName: text('last_name').notNull(),
  dni: text('dni').notNull().unique(),
  email: text('email'),
  phone: text('phone'),
  planId: integer('plan_id')
    .notNull()
    .references(() => plans.id),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const memberships = pgTable('memberships', {
  id: serial('id').primaryKey(),
  studentId: integer('student_id')
    .notNull()
    .unique()
    .references(() => students.id),
  planId: integer('plan_id')
    .notNull()
    .references(() => plans.id),
  startDate: date('start_date', { mode: 'string' }).notNull(),
  // Último día válido, inclusive.
  endDate: date('end_date', { mode: 'string' }).notNull(),
});

export const payments = pgTable('payments', {
  id: uuid('id').primaryKey().defaultRandom(),
  studentId: integer('student_id')
    .notNull()
    .references(() => students.id),
  planId: integer('plan_id')
    .notNull()
    .references(() => plans.id),
  // Pesos enteros.
  amount: integer('amount').notNull(),
  // mercadopago | efectivo | transferencia
  method: text('method').notNull(),
  // pendiente | aprobado | rechazado | cancelado | devuelto
  status: text('status').notNull(),
  mpPaymentId: text('mp_payment_id').unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
});

export const notificationLogs = pgTable(
  'notification_logs',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id),
    type: text('type').notNull(),
    endDate: date('end_date', { mode: 'string' }).notNull(),
    channel: text('channel').notNull(),
    sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('notification_logs_student_type_end_idx').on(t.studentId, t.type, t.endDate)],
);

export const adminUsers = pgTable('admin_users', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
});
