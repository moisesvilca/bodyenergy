import type { Alumna, AlumnaInput } from '@bodyenergy/shared'

/** Valores del formulario: todos strings, como vienen de los inputs. */
export type AlumnaFormValues = {
  firstName: string
  lastName: string
  dni: string
  email: string
  phone: string
  planId: string
  endDate: string
  isActive: boolean
}

const vacioANull = (s: string): string | null => {
  const t = s.trim()
  return t === '' ? null : t
}

export function toAlumnaInput(v: AlumnaFormValues): AlumnaInput {
  return {
    firstName: v.firstName.trim(),
    lastName: v.lastName.trim(),
    dni: v.dni.trim(),
    email: vacioANull(v.email),
    phone: vacioANull(v.phone),
    planId: Number(v.planId),
    endDate: vacioANull(v.endDate),
    isActive: v.isActive,
  }
}

export function fromAlumna(a: Alumna): AlumnaFormValues {
  return {
    firstName: a.firstName,
    lastName: a.lastName,
    dni: a.dni,
    email: a.email ?? '',
    phone: a.phone ?? '',
    planId: String(a.planId),
    endDate: a.endDate ?? '',
    isActive: a.isActive,
  }
}
