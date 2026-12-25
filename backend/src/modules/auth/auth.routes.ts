import { Router } from 'express'
import {
  register,
  login,
  getMe,
  updateMe,
  logout,
  changePassword,
  startGoogleLogin,
  googleCallback,
} from './auth.controller.js'
import { authenticate } from '../../middlewares/auth.middleware.js'

const authRouter = Router()

//API đăng ký
authRouter.post('/register', register)

//API đăng nhập
authRouter.post('/login', login)

//Đăng nhập bằng Google: trình duyệt mở trực tiếp, trả chuyển trang (302)
authRouter.get('/google', startGoogleLogin)
authRouter.get('/google/callback', googleCallback)

//API lấy người đang đăng nhập
authRouter.get('/me', authenticate, getMe)

// API đổi mật khẩu
authRouter.post('/change-password', authenticate, changePassword)

//API cập nhật tên hiển thị
authRouter.patch('/me', authenticate, updateMe)

//API đăng xuất
authRouter.post('/logout', authenticate, logout)

export default authRouter
