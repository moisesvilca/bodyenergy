import { describe, expect, it } from 'vitest'
import { formatARS, formatFecha } from './format'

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
