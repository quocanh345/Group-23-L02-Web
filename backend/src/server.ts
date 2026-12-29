import express from 'express'
import cors from 'cors'
import indexRouter from './routes/index.js'

import cookieParser from 'cookie-parser'

import type { Request, Response } from 'express'

import { errorHandler } from './middlewares/error.middleware.js'
import { getFrontendOrigin } from './lib/frontend.js'

const app = express()
const port = Number(process.env.PORT) || 3000

//CORS: cho phép Frontend gọi Backend
app.use(
  cors({
    origin: getFrontendOrigin(),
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
