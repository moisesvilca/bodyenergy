import { z } from 'zod';

// Contrato compartido entre backend y frontend. Los tipos se infieren de los esquemas.

/** Texto opcional: el string vacío se convierte en null. */
const vacioANull = <T extends z.ZodType>(schema: T) =>
  z.preprocess((valor) => (valor === '' ? null : valor), schema.nullable());

export const estadoSchema = z.enum(['al_dia', 'por_vencer', 'vencida', 'sin_membresia']);
export type Estado = z.infer<typeof estadoSchema>;

/** Fecha de calendario `YYYY-MM-DD` (nunca se parsea con `new Date`). */
export const fechaSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export type Fecha = z.infer<typeof fechaSchema>;

const documentoSchema = z.string().min(1).max(20);

export const membresiaRequestSchema = z.object({ documento: documentoSchema });
export type MembresiaRequest = z.infer<typeof membresiaRequestSchema>;

export const membresiaResponseSchema = z.object({
  firstName: z.string(),
  planName: z.string(),
  price: z.number().int(),
  endDate: fechaSchema.nullable(),
  estado: estadoSchema,
});
export type MembresiaResponse = z.infer<typeof membresiaResponseSchema>;

export const iniciarPagoRequestSchema = z.object({ documento: documentoSchema });
export type IniciarPagoRequest = z.infer<typeof iniciarPagoRequestSchema>;

export const iniciarPagoResponseSchema = z.object({ checkoutUrl: z.url() });
export type IniciarPagoResponse = z.infer<typeof iniciarPagoResponseSchema>;

export const loginRequestSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});
export type LoginRequest = z.infer<typeof loginRequestSchema>;

export const loginResponseSchema = z.object({ token: z.string() });
export type LoginResponse = z.infer<typeof loginResponseSchema>;

export const planSchema = z.object({
  id: z.number().int(),
  name: z.string().min(1).max(60),
  price: z.number().int().positive(),
  durationDays: z.number().int().min(1).max(366),
  isActive: z.boolean(),
});
export type Plan = z.infer<typeof planSchema>;

export const planInputSchema = planSchema.omit({ id: true }).extend({
  isActive: z.boolean().default(true),
});
export type PlanInput = z.infer<typeof planInputSchema>;

export const alumnaSchema = z.object({
  id: z.number().int(),
  firstName: z.string(),
  lastName: z.string(),
  dni: z.string(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  planId: z.number().int(),
  planName: z.string(),
  isActive: z.boolean(),
  endDate: fechaSchema.nullable(),
  estado: estadoSchema,
});
export type Alumna = z.infer<typeof alumnaSchema>;

export const alumnaInputSchema = z.object({
  firstName: z.string().min(1).max(60),
  lastName: z.string().min(1).max(60),
  dni: z.string().min(1).max(20),
  email: vacioANull(z.email()),
  phone: vacioANull(z.string()),
  planId: z.number().int(),
  endDate: fechaSchema.nullable(),
  isActive: z.boolean().default(true),
});
export type AlumnaInput = z.infer<typeof alumnaInputSchema>;

export const pagoMetodoSchema = z.enum(['mercadopago', 'efectivo', 'transferencia']);
export type PagoMetodo = z.infer<typeof pagoMetodoSchema>;

export const pagoEstadoSchema = z.enum(['pendiente', 'aprobado', 'rechazado', 'cancelado', 'devuelto']);
export type PagoEstado = z.infer<typeof pagoEstadoSchema>;

export const pagoSchema = z.object({
  id: z.uuid(),
  studentId: z.number().int(),
  alumnaNombre: z.string(),
  planName: z.string(),
  amount: z.number().int(),
  method: pagoMetodoSchema,
  status: pagoEstadoSchema,
  createdAt: z.iso.datetime(),
  approvedAt: z.iso.datetime().nullable(),
});
export type Pago = z.infer<typeof pagoSchema>;

export const pagosResponseSchema = z.object({
  pagos: z.array(pagoSchema),
  totalAprobado: z.number().int(),
});
export type PagosResponse = z.infer<typeof pagosResponseSchema>;

export const pagoManualRequestSchema = z.object({
  studentId: z.number().int(),
  method: z.enum(['efectivo', 'transferencia']),
});
export type PagoManualRequest = z.infer<typeof pagoManualRequestSchema>;

export const pagoManualResponseSchema = z.object({ endDate: fechaSchema });
export type PagoManualResponse = z.infer<typeof pagoManualResponseSchema>;

export const resumenResponseSchema = z.object({
  alDia: z.number().int(),
  porVencer: z.number().int(),
  vencidas: z.number().int(),
  sinMembresia: z.number().int(),
  cobradoMes: z.number().int(),
  proximos: z.array(alumnaSchema),
  ultimosPagos: z.array(pagoSchema),
});
export type ResumenResponse = z.infer<typeof resumenResponseSchema>;

export const errorResponseSchema = z.object({ error: z.string() });
export type ErrorResponse = z.infer<typeof errorResponseSchema>;
