import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import App from './App'
import { applyAppearance, loadAppearance } from './utils/appearance'
import './index.css'

// Áp dụng cỡ chữ và màu nền đã lưu trước khi vẽ trang để không bị nháy
applyAppearance(loadAppearance())

const router = createBrowserRouter([
  {
    path: '*',
    element: <App />,
  },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
