import { describe, expect, it } from 'vitest';
import { alumnaInputSchema, fechaSchema, planInputSchema } from './index';

const alumnaValida = {
  firstName: 'Lucía',
  lastName: 'Pérez',
  dni: '30123456',
  email: 'lucia@example.com',
  phone: '3512345678',
  planId: 1,
  endDate: '2027-01-15',
};

describe('alumnaInputSchema', () => {
  it('convierte email vacío en null', () => {
    expect(alumnaInputSchema.parse({ ...alumnaValida, email: '' }).email).toBeNull();
  });

  it('convierte teléfono vacío en null', () => {
    expect(alumnaInputSchema.parse({ ...alumnaValida, phone: '' }).phone).toBeNull();
  });

  it('isActive es true por defecto', () => {
    expect(alumnaInputSchema.parse(alumnaValida).isActive).toBe(true);
  });
});

describe('fechaSchema', () => {
  it('rechaza el formato DD/MM/YYYY', () => {
    expect(fechaSchema.safeParse('15/01/2027').success).toBe(false);
  });

  it('acepta YYYY-MM-DD', () => {
    expect(fechaSchema.safeParse('2027-01-15').success).toBe(true);
  });
});

describe('planInputSchema', () => {
  it('rechaza precio 0', () => {
    expect(planInputSchema.safeParse({ name: 'Mensual', price: 0, durationDays: 30 }).success).toBe(false);
  });
});
