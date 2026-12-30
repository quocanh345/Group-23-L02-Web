import { ArrowRight, BookOpenCheck, ClipboardCheck, Files } from 'lucide-react'
import { Link } from 'react-router'
import { statsApi } from '../api/stats'
import { useBlockData } from '../hooks/useBlockData'
import BlockStatus from './BlockStatus'
import './TodayStats.css'

const metrics = [
  { key: 'questionSetCount', label: 'Đề đã tạo', icon: Files, tone: '' },
  {
    key: 'answeredCount',
    label: 'Câu đã luyện',
    icon: BookOpenCheck,
    tone: 'cyan',
  },
  {
    key: 'attemptCount',
    label: 'Bài đã làm',
    icon: ClipboardCheck,
    tone: 'amber',
  },
] as const

async function loadToday() {
  return (await statsApi.getToday()).data
}

export default function TodayStats() {
  const { data, loading, error, reload } = useBlockData(loadToday)
  return (
    <section className="ui-card today-stats" aria-label="Hoạt động hôm nay">
      <div className="study-card-heading">
        <h2>Hôm nay</h2>
        <Link to="/stats" className="study-link">
          Thống kê <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
      <BlockStatus loading={loading} error={error} onRetry={reload} />
      {data && (
        <dl>
          {metrics.map(({ key, label, icon: Icon, tone }) => (
            <div key={key}>
              <dt>
                <span className={`study-icon ${tone}`}>
                  <Icon size={19} aria-hidden="true" />
                </span>
                {label}
              </dt>
              <dd>{data[key].toLocaleString('vi-VN')}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  )
}
