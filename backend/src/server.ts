import express from 'express'
import cors from 'cors'
import indexRouter from './routes/index.js'

import cookieParser from 'cookie-parser'

import type { Request, Response } from 'express'

import { errorHandler } from './middlewares/error.middleware.js'

const app = express()
const port = Number(process.env.PORT) || 3000

const resolveTrustProxy = (): boolean | number | string => {
  const raw = process.env.TRUST_PROXY?.trim()

  if (!raw) {
    return process.env.NODE_ENV === 'production' ? 1 : false
  }

  const normalized = raw.toLowerCase()
  if (normalized === 'false' || normalized === '0') return false
  if (normalized === 'true') return true
  if (/^\d+$/.test(raw)) return Number(raw)

  return raw
}

// Ẩn thông tin framework và tin reverse proxy khi chạy production để req.ip đúng
app.disable('x-powered-by')
app.set('trust proxy', resolveTrustProxy())

// Các security header cơ bản cho mọi phản hồi API
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  next()
})

//CORS: cho phép Frontend gọi Backend
app.use(
  cors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
    credentials: true,
  }),
)

const largeJsonParser = express.json({
  limit: '1mb',
})

app.post('/api/questions/parse', largeJsonParser)

app.post(
  '/api/subjects/:subjectId/question-sets/import',
  express.json({
    limit: '12mb',
  }),
)

app.post('/api/subjects/:subjectId/questions/bulk', largeJsonParser)

app.patch(
  '/api/questions/:id',
  express.json({
    limit: '3mb',
  }),
)

app.post(
  '/api/ai/solve-drafts',
  express.json({
    limit: '6mb',
  }),
)

app.use(express.json())

//Đọc Cookie
app.use(cookieParser())

//Mọi route đều có tiền tố /api
app.use('/api', indexRouter)

//Đường dẫn không tồn tại
app.use((req: Request, res: Response) => {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `Không tìm thấy đường dẫn ${req.method} ${req.originalUrl}`,
    },
  })
})

//Xử lý lỗi chung
app.use(errorHandler)

//Khởi động Server
app.listen(port, () => {
  console.log(`Backend đang chạy tại http://localhost:${port}`)
})
