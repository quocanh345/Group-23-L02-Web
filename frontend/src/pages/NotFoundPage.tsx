import { Link } from 'react-router'

export default function NotFoundPage() {
  return (
    <section>
      <h1>404 - Không tìm thấy trang</h1>
      <p>Trang bạn truy cập không tồn tại.</p>

      <Link to="/dashboard">Quay về trang chủ</Link>
    </section>
  )
}
