import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type SubmitEvent,
} from 'react'

import { authApi } from '../api/auth'
import { ApiError, setUnauthorizedHandler } from '../api/client'
import type { User } from '../api/types'

import {
  normalizeEmail,
  isValidEmail,
  isValidPassword,
  isValidFullName,
  isWithin72Bytes,
} from '../utils/auth'

type FieldErrors = Record<string, string>

export function useEduQuizAuth() {
  const [user, setUser] = useState<User | null>(null)

  const [initializing, setInitializing] = useState(true)

  const [loading, setLoading] = useState(false)

  const [alert, setAlert] = useState<string | null>(null)

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})

  const submitting = useRef(false)

  const [sessionError, setSessionError] = useState<string | null>(null)

  const [sessionCheck, setSessionCheck] = useState(0)

  // true khi người dùng tự bấm Đăng xuất: khi đó không cần nhớ trang cũ
  const [loggedOut, setLoggedOut] = useState(false)

  const [loginEmail, setLoginEmail] = useState('')
  const [loginPassword, setLoginPassword] = useState('')

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [signupPassword, setSignupPassword] = useState('')
  const [signupConfirm, setSignupConfirm] = useState('')

  // Kiểm tra cookie khi mở hoặc tải lại trang
  useEffect(() => {
    let active = true

    async function initializeAuth() {
      try {
        const response = await authApi.getMe()

        if (active) {
          setUser(response.data)
        }
      } catch (error) {
        if (!active) return

        if (error instanceof ApiError && error.status === 401) {
          setUser(null)
        } else {
          setSessionError('Không thể kiểm tra phiên đăng nhập')
        }
      } finally {
        if (active) {
          setInitializing(false)
        }
      }
    }

    void initializeAuth()

    return () => {
      active = false
    }
  }, [sessionCheck])

  // API trả 401 giữa chừng (cookie hết hạn hoặc bị xóa): xóa user để
  // ProtectedRoute chuyển về /login
  const expireSession = useCallback(() => {
    setUser(null)
    setLoggedOut(false)
    setFieldErrors({})
    setAlert('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.')
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(expireSession)

    return () => setUnauthorizedHandler(null)
  }, [expireSession])

  // Trang Cài đặt gọi sau khi đổi tên để header hiện tên mới ngay
  function updateUser(next: User) {
    setUser(next)
  }

  function retrySession() {
    setSessionError(null)
    setInitializing(true)
    setSessionCheck((value) => value + 1)
  }

  const clearErrors = useCallback(() => {
    setAlert(null)
    setFieldErrors({})
  }, [])

  // Giữ lỗi của các ô khác, chỉ bỏ phản hồi đã cũ ở ô vừa sửa.
  function editField(field: string, setValue: (value: string) => void) {
    return (value: string) => {
      setValue(value)
      setAlert(null)
      const resetConfirm = field === 'password' && fieldErrors.confirmPassword
      if (!fieldErrors[field] && !resetConfirm) return

      const next = { ...fieldErrors }
      delete next[field]
      if (resetConfirm) delete next.confirmPassword
      setFieldErrors(next)
    }
  }

  function handleError(error: unknown) {
    if (error instanceof ApiError) {
      const errors: FieldErrors = {}

      for (const detail of error.details) {
        errors[detail.field] = detail.message
      }

      if (error.code === 'EMAIL_TAKEN') {
        setFieldErrors({ ...errors, email: 'Email này đã được đăng ký' })
        return
      }

      setFieldErrors(errors)

      if (error.status === 401) {
        setAlert('Email hoặc mật khẩu không đúng')
      } else {
        setAlert(error.message)
      }

      return
    }

    setAlert(
      error instanceof Error
        ? error.message
        : 'Đã xảy ra lỗi, vui lòng thử lại',
    )
  }

  async function signin(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()

    if (submitting.current) return

    clearErrors()

    const address = normalizeEmail(loginEmail)
    const errors: FieldErrors = {}

    if (!isValidEmail(address)) {
      errors.email = 'Email không hợp lệ'
    }

    if (!loginPassword) {
      errors.password = 'Vui lòng nhập mật khẩu'
    } else if (!isWithin72Bytes(loginPassword)) {
      errors.password = 'Mật khẩu không quá 72 byte'
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      return
    }

    submitting.current = true
    setLoading(true)

    try {
      const response = await authApi.login({
        email: address,
        password: loginPassword,
      })

      setUser(response.data)
      setLoggedOut(false)
      setLoginPassword('')
    } catch (error) {
      handleError(error)
    } finally {
      submitting.current = false
      setLoading(false)
    }
  }

  async function signup(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()

    if (submitting.current) return

    clearErrors()

    const address = normalizeEmail(email)
    const name = fullName.trim()

    const errors: FieldErrors = {}

    if (!isValidFullName(name)) {
      errors.fullName = 'Họ tên phải từ 1 đến 100 ký tự'
    }

    if (!isValidEmail(address)) {
      errors.email = 'Email không hợp lệ'
    }

    if (!isValidPassword(signupPassword)) {
      errors.password = 'Mật khẩu ít nhất 8 ký tự và tối đa 72 byte'
    }

    if (signupPassword !== signupConfirm) {
      errors.confirmPassword = 'Mật khẩu xác nhận không trùng khớp'
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      return
    }

    submitting.current = true
    setLoading(true)

    try {
      const response = await authApi.register({
        email: address,
        password: signupPassword,
        fullName: name,
      })

      setUser(response.data)
      setFullName('')
      setEmail('')
      setSignupPassword('')
      setSignupConfirm('')
    } catch (error) {
      handleError(error)
    } finally {
      submitting.current = false
      setLoading(false)
    }
  }

  async function logout() {
    if (submitting.current) return

    submitting.current = true
    setLoading(true)

    clearErrors()

    try {
      await authApi.logout()

      setUser(null)
      setLoggedOut(true)
      setLoginPassword('')
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setUser(null)
        setLoggedOut(true)
      } else {
        handleError(error)
      }
    } finally {
      submitting.current = false
      setLoading(false)
    }
  }

  return {
    user,
    loggedOut,
    initializing,
    sessionError,
    retrySession,
    loading,
    alert,
    fieldErrors,

    loginEmail,
    setLoginEmail: editField('email', setLoginEmail),
    loginPassword,
    setLoginPassword: editField('password', setLoginPassword),

    fullName,
    setFullName: editField('fullName', setFullName),
    email,
    setEmail: editField('email', setEmail),
    signupPassword,
    setSignupPassword: editField('password', setSignupPassword),
    signupConfirm,
    setSignupConfirm: editField('confirmPassword', setSignupConfirm),

    clearErrors,
    signin,
    signup,
    logout,
    updateUser,
    // client.ts không tự xử lý 401 của nhóm /api/auth/*, nên trang nào gọi
    // PATCH /api/auth/me hay đổi mật khẩu mà nhận 401 thì gọi hàm này
    expireSession,
  }
}
