import { Link } from 'react-router'

export default function NotFoundPage() {
  return (
    <main className="not-found-page">
      <section className="not-found-card">
        <p className="not-found-code">404</p>
        <h1>Không tìm thấy trang</h1>
        <p>Trang bạn truy cập không tồn tại.</p>

        <Link to="/subjects">Về danh sách môn</Link>
      </section>
    </main>
  )
}
