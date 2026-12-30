import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

export type FormFieldProps = {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  placeholder: string
  autoComplete: string
  disabled?: boolean
  error?: string
  hintId?: string
  labelAction?: ReactNode
  icon?: LucideIcon
}

export default function FormField({
  id,
  label,
  value,
  onChange,
  placeholder,
  autoComplete,
  disabled,
  error,
  hintId,
  labelAction,
  icon: Icon,
  type = 'text',
  maxLength,
  children,
}: FormFieldProps & {
  type?: 'email' | 'text' | 'password'
  maxLength?: number
  children?: ReactNode
}) {
  const fieldLabel = <label htmlFor={id}>{label}</label>
  return (
    <div className="field">
      {labelAction ? (
        <div className="field-head">
          {fieldLabel}
          {labelAction}
        </div>
      ) : (
        fieldLabel
      )}

      <div className="input-wrap">
        {Icon && <Icon className="field-icon" size={19} aria-hidden="true" />}
        <input
          className="ui-input"
          id={id}
          name={id}
          type={type}
          autoComplete={autoComplete}
          maxLength={maxLength}
          placeholder={placeholder}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : hintId}
          required
        />
        {children}
      </div>

      {error && (
        <p id={`${id}-error`} className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
