import type { Alumna } from '@bodyenergy/shared'
import { describe, expect, it } from 'vitest'
import { fromAlumna, toAlumnaInput, type AlumnaFormValues } from './alumnaForm'

const base: AlumnaFormValues = {
  firstName: ' Lucía ',
  lastName: ' Pérez ',
  dni: ' 30123456 ',
  email: '',
  phone: '',
  planId: '2',
  endDate: '',
  isActive: true,
}

describe('toAlumnaInput', () => {
  it('convierte vacíos en null y planId en número', () => {
    const r = toAlumnaInput({ ...base, email: '  ', endDate: '', planId: '2' })
    expect(r.email).toBeNull()
    expect(r.phone).toBeNull()
    expect(r.endDate).toBeNull()
    expect(r.planId).toBe(2)
    expect(r.firstName).toBe('Lucía')
    expect(r.dni).toBe('30123456')
  })

  it('mantiene la fecha de vencimiento', () => {
    expect(toAlumnaInput({ ...base, endDate: '2027-03-01' }).endDate).toBe('2027-03-01')
  })
})

describe('fromAlumna', () => {
  it('pasa los null a string vacío', () => {
    const a: Alumna = {
      id: 1,
      firstName: 'Ana',
      lastName: 'Gómez',
      dni: '1',
      email: null,
      phone: null,
      planId: 3,
      planName: 'Mensual',
      isActive: true,
      endDate: null,
      estado: 'sin_membresia',
    }
    const v = fromAlumna(a)
    expect(v.email).toBe('')
    expect(v.phone).toBe('')
    expect(v.endDate).toBe('')
    expect(v.planId).toBe('3')
  })
})
