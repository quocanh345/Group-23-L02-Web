import type { Request, Response } from 'express'
import { generateAccessToken } from './auth.utils.js'
import { COOKIE_NAME, cookieOptions } from './auth.cookie.js'
import { authService } from './auth.service.js'
import { UnauthenticatedError } from '../../lib/errors.js'
import { validate } from '../../lib/validate.js'
import {
  registerSchema,
  loginSchema,
  updateMeSchema,
  changePasswordSchema,
} from './auth.schema.js'

//Register
export const register = async (req: Request, res: Response) => {
  const data = validate(registerSchema, req.body)

  //Gọi service đăng ký
  const user = await authService.register({
    email: data.email,
    password: data.password,
    fullName: data.fullName,
  })

  //Tạo JWT
  const accessToken = generateAccessToken({
    userId: user.id,
    role: user.role,
  })
  //Lưu JWT trong HTTPOnly Cookie
  res.cookie(COOKIE_NAME, accessToken, cookieOptions)

  return res.status(201).json({ data: user })
}

//Login
export const login = async (req: Request, res: Response) => {
  const data = validate(loginSchema, req.body)

  //Gọi service đăng nhập
  const user = await authService.login({
    email: data.email,
    password: data.password,
  })

  //Tạo JWT
  const accessToken = generateAccessToken({
    userId: user.id,
    role: user.role,
  })

  res.cookie(COOKIE_NAME, accessToken, cookieOptions)

  return res.status(200).json({
    data: user,
  })
}

export const getMe = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new UnauthenticatedError()
  }

  const user = await authService.getCurrentUser(req.user.userId)

  return res.status(200).json({ data: user })
}

export const updateMe = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new UnauthenticatedError()
  }

  const data = validate(updateMeSchema, req.body)

  const user = await authService.updateFullName(req.user.userId, data.fullName)

  return res.status(200).json({ data: user })
}

export const logout = (_req: Request, res: Response) => {
  res.clearCookie(COOKIE_NAME, cookieOptions)

  return res.status(204).end()
}

export const changePassword = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new UnauthenticatedError()
  }

  const data = validate(changePasswordSchema, req.body)

  await authService.changePassword(req.user.userId, data)

  return res.status(204).end()
}
