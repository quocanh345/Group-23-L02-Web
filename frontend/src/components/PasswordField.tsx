import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import FormField, { type FormFieldProps } from './FormField'

export default function PasswordField(props: FormFieldProps) {
  const [visible, setVisible] = useState(false)
  const Icon = visible ? EyeOff : Eye
  const action = visible ? 'Ẩn' : 'Hiện'

  return (
    <FormField {...props} type={visible ? 'text' : 'password'}>
      <button
        type="button"
        className="eye"
        onClick={() => setVisible((value) => !value)}
        disabled={props.disabled}
        aria-label={`${action} ${props.label.toLocaleLowerCase('vi-VN')}`}
        aria-controls={props.id}
      >
        {props.icon ? <Icon size={19} aria-hidden="true" /> : action}
      </button>
    </FormField>
  )
}
