import { describe, expect, it } from 'vitest';
import { addDays, diffDays, todayIn } from '../src/domain/dates';
import { membershipStatus, reminderTypeFor, renewEndDate } from '../src/domain/membership';
import { normalizeDni } from '../src/domain/dni';

describe('fechas', () => {
  it('addDays cruza meses y años bisiestos', () => {
    expect(addDays('2027-01-30', 3)).toBe('2027-02-02');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });

  it('diffDays devuelve a - b en días', () => {
    expect(diffDays('2027-01-15', '2027-01-10')).toBe(5);
  });

  it('todayIn usa el día local, no el de UTC', () => {
    expect(todayIn('America/Argentina/Cordoba', new Date('2027-01-15T02:30:00Z'))).toBe('2027-01-14');
  });
});

describe('renewEndDate', () => {
  it('renovación anticipada suma sobre el vencimiento actual', () => {
    expect(renewEndDate('2027-01-15', '2027-01-10', 30)).toBe('2027-02-14');
  });
  it('vencida suma desde hoy', () => {
    expect(renewEndDate('2027-01-05', '2027-01-10', 30)).toBe('2027-02-09');
  });
  it('sin membresía suma desde hoy', () => {
    expect(renewEndDate(null, '2027-01-10', 30)).toBe('2027-02-09');
  });
  it('vence hoy suma desde hoy', () => {
    expect(renewEndDate('2027-01-10', '2027-01-10', 30)).toBe('2027-02-09');
  });
});

describe('membershipStatus', () => {
  const today = '2027-01-10';
  it.each([
    [null, 'sin_membresia'],
    ['2027-01-14', 'al_dia'],
    ['2027-01-13', 'por_vencer'],
    ['2027-01-10', 'por_vencer'],
    ['2027-01-09', 'vencida'],
  ] as const)('%s → %s', (end, expected) => {
    expect(membershipStatus(end, today)).toBe(expected);
  });
});

describe('reminderTypeFor', () => {
  const today = '2027-01-10';
  it.each([
    ['2027-01-13', 'por_vencer'],
    ['2027-01-10', 'vence_hoy'],
    ['2027-01-09', 'vencida'],
    ['2027-01-12', null],
    ['2027-01-08', null],
  ] as const)('%s → %s', (end, expected) => {
    expect(reminderTypeFor(end, today)).toBe(expected);
  });
});

describe('normalizeDni', () => {
  it('saca puntos, espacios y guiones', () => {
    expect(normalizeDni(' 30.123.456 ')).toBe('30123456');
    expect(normalizeDni('30-123-456')).toBe('30123456');
  });
  it('acepta 7 dígitos', () => {
    expect(normalizeDni('1234567')).toBe('1234567');
  });
  it('rechaza letras y largos inválidos', () => {
    expect(normalizeDni('30a23456')).toBeNull();
    expect(normalizeDni('123456')).toBeNull();
    expect(normalizeDni('123456789')).toBeNull();
  });
});
