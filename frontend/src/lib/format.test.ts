import { describe, expect, it } from 'vitest'
import { formatARS, formatFecha, formatFechaISO, mesActual } from './format'

describe('formatFechaISO', () => {
  it('muestra el día local de Argentina, no el de UTC', () => {
    expect(formatFechaISO('2027-02-01T02:30:00Z')).toBe('31/01/2027')
    expect(formatFechaISO('2027-02-01T03:00:00Z')).toBe('01/02/2027')
  })
})

describe('mesActual', () => {
  it('usa el mes de Argentina cerca de la medianoche UTC', () => {
    expect(mesActual(new Date('2027-02-01T02:30:00Z'))).toBe('2027-01')
    expect(mesActual(new Date('2027-02-01T03:00:00Z'))).toBe('2027-02')
  })
})

describe('formatARS', () => {
  it('formatea pesos enteros con separador de miles', () => {
    expect(formatARS(25000)).toBe('$25.000')
  })
})

describe('formatFecha', () => {
  it('muestra la fecha sin correrla un día', () => {
    expect(formatFecha('2027-01-15')).toBe('15/01/2027')
    expect(formatFecha('2027-12-31')).toBe('31/12/2027')
  })
})
