import { useId } from 'react'
import type { ButtonHTMLAttributes, HTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react'

const campo =
  'w-full rounded-lg border border-borde bg-campo px-3 py-2 text-base focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'ghost'
}

export function Button({ variant = 'primary', className = '', ...props }: ButtonProps) {
  const base =
    'rounded-lg px-4 py-2 font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50'
  const estilos =
    variant === 'primary'
      ? 'bg-brand text-white hover:bg-brand-dark'
      : 'bg-transparent text-texto hover:bg-hover'
  return <button className={`${base} ${estilos} ${className}`} {...props} />
}

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string | null
  hint?: string
}

export function Input({ label, error, hint, id, className = '', ...props }: InputProps) {
  const autoId = useId()
  const inputId = id ?? autoId
  const ayudaId = hint ? `${inputId}-ayuda` : undefined
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={inputId} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={inputId}
        className={`${campo} ${className}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={ayudaId}
        {...props}
      />
      {hint && (
        <p id={ayudaId} className="text-xs text-texto-suave">
          {hint}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  )
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string
}

export function Select({ label, id, className = '', children, ...props }: SelectProps) {
  const autoId = useId()
  const selectId = id ?? autoId
  return (
    <div className="flex flex-col gap-1">
      {label && (
        <label htmlFor={selectId} className="text-sm font-medium">
          {label}
        </label>
      )}
      <select id={selectId} className={`${campo} ${className}`} {...props}>
        {children}
      </select>
    </div>
  )
}

export function Card({ className = '', children, ...props }: HTMLAttributes<HTMLDivElement> & { children?: ReactNode }) {
  return (
    <div className={`rounded-xl border border-borde bg-superficie p-4 shadow-sm ${className}`} {...props}>
      {children}
    </div>
  )
}
