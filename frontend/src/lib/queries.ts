import type {
  Alumna,
  AlumnaInput,
  Estado,
  PagoManualRequest,
  PagoEstado,
  PagoManualResponse,
  PagosResponse,
  Plan,
  PlanInput,
  ResumenResponse,
} from '@bodyenergy/shared'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './api'

export interface FiltrosAlumnas {
  estado?: Estado
  q?: string
  incluirInactivas?: boolean
}

const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) })
const put = (body: unknown): RequestInit => ({ method: 'PUT', body: JSON.stringify(body) })

export const useResumen = () =>
  useQuery({ queryKey: ['resumen'], queryFn: () => api<ResumenResponse>('/admin/resumen') })

export function useAlumnas(filtros: FiltrosAlumnas = {}) {
  const params = new URLSearchParams()
  if (filtros.estado) params.set('estado', filtros.estado)
  if (filtros.q) params.set('q', filtros.q)
  if (filtros.incluirInactivas) params.set('incluirInactivas', '1')
  const qs = params.toString()
  return useQuery({
    queryKey: ['alumnas', filtros],
    queryFn: () => api<Alumna[]>(`/admin/alumnas${qs ? `?${qs}` : ''}`),
    placeholderData: keepPreviousData,
  })
}

/** Crea (sin `id`) o edita (con `id`) una alumna. */
export function useGuardarAlumna() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: AlumnaInput & { id?: number }) =>
      id === undefined
        ? api<Alumna>('/admin/alumnas', post(input))
        : api<Alumna>(`/admin/alumnas/${id}`, put(input)),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['alumnas'] })
      void qc.invalidateQueries({ queryKey: ['resumen'] })
    },
  })
}

export const usePlanes = () =>
  useQuery({ queryKey: ['planes'], queryFn: () => api<Plan[]>('/admin/planes') })

/** Crea (sin `id`) o edita (con `id`) un plan. */
export function useGuardarPlan() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: PlanInput & { id?: number }) =>
      id === undefined
        ? api<Plan>('/admin/planes', post(input))
        : api<Plan>(`/admin/planes/${id}`, put(input)),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['planes'] })
      void qc.invalidateQueries({ queryKey: ['alumnas'] })
    },
  })
}

/** `mes` con formato `YYYY-MM`. */
export const usePagos = (mes: string, estado?: PagoEstado) =>
  useQuery({
    queryKey: ['pagos', mes, estado ?? null],
    placeholderData: keepPreviousData,
    queryFn: () =>
      api<PagosResponse>(`/admin/pagos?mes=${encodeURIComponent(mes)}${estado ? `&estado=${estado}` : ''}`),
  })

export function usePagoManual() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: PagoManualRequest) => api<PagoManualResponse>('/admin/pagos/manual', post(input)),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['pagos'] })
      void qc.invalidateQueries({ queryKey: ['alumnas'] })
      void qc.invalidateQueries({ queryKey: ['resumen'] })
    },
  })
}

export const useProbarTelegram = () =>
  useMutation({ mutationFn: () => api<void>('/admin/telegram/prueba', { method: 'POST' }) })
