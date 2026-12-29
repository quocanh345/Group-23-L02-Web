import { useId, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import type { AttemptSummary } from '../api/types'

const scores = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 })
const dates = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
})
const timestamps = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

export default function ScoreTrendChart({
  attempts,
}: {
  attempts: AttemptSummary[]
}) {
  const gradient = useId()
  // Các lượt cách đều theo thứ tự bắt đầu, không theo số ngày giữa hai lượt.
  const points = attempts
    .flatMap(({ score, id, startedAt, set }) =>
      score === null
        ? []
        : [{ id, score, title: set.title, date: new Date(startedAt) }],
    )
    .reverse()
  const last = points.length - 1
  const [index, setIndex] = useState(last)

  if (points.length === 0)
    return (
      <>
        <h2>Xu hướng điểm</h2>
        <p className="stats-empty">Chưa có điểm để hiển thị.</p>
      </>
    )

  const active = points[index]
  const delta = Math.round((points[last].score - points[0].score) * 100) / 100
  const Trend = delta < 0 ? TrendingDown : TrendingUp
  const line = points
    .map(
      ({ score }, i) => `${(i * 100) / Math.max(1, last)},${100 - score * 10}`,
    )
    .join(' ')

  return (
    <>
      <div className="study-card-heading">
        <h2>Xu hướng điểm</h2>
        {last > 0 && (
          <span
            className={`stats-delta${delta > 0 ? ' is-up' : delta < 0 ? ' is-down' : ''}`}
          >
            {delta !== 0 && <Trend size={17} aria-hidden="true" />}
            {delta === 0
              ? 'Không đổi'
              : `${delta > 0 ? '+' : ''}${scores.format(delta)} điểm`}
          </span>
        )}
      </div>
      {last > 0 && (
        <p className="stats-hint">
          {points.length} lượt gần nhất · Lượt cuối so với lượt đầu
        </p>
      )}
      {points.length < 4 ? (
        <ol className="stats-recent">
          {points.map((point) => (
            <li key={point.id}>
              <div>
                <strong>{point.title}</strong>
                <p>{timestamps.format(point.date)}</p>
              </div>
              <strong>{scores.format(point.score)}/10</strong>
            </li>
          ))}
        </ol>
      ) : (
        <>
          <div className="stats-chart">
            <div aria-hidden="true">
              {[10, 7.5, 5, 2.5, 0].map((tick) => (
                <div
                  key={tick}
                  className="stats-gridline"
                  style={{ top: `${100 - tick * 10}%` }}
                >
                  <span>{scores.format(tick)}</span>
                </div>
              ))}
              <svg viewBox="0 0 100 100" preserveAspectRatio="none">
                <defs>
                  <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
                    <stop
                      offset="0%"
                      stopColor="currentColor"
                      stopOpacity="0.23"
                    />
                    <stop
                      offset="100%"
                      stopColor="currentColor"
                      stopOpacity="0.015"
                    />
                  </linearGradient>
                </defs>
                <polygon
                  points={`0,100 ${line} 100,100`}
                  fill={`url(#${gradient})`}
                />
                <polyline
                  points={line}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
              {points.map((point, i) => (
                <div
                  key={point.id}
                  className={`stats-point${i === index ? ' is-current' : ''}${i === Math.floor(last / 2) ? ' is-middle' : ''}`}
                  style={{ left: `${(i * 100) / last}%` }}
                >
                  <span style={{ bottom: `${point.score * 10}%` }}>
                    <b>{scores.format(point.score)}</b>
                  </span>
                  <small>{dates.format(point.date)}</small>
                </div>
              ))}
            </div>
            <input
              type="range"
              min={1}
              max={points.length}
              step={1}
              value={index + 1}
              aria-label="Chọn lượt làm bài trên biểu đồ"
              aria-valuetext={`Lượt ${index + 1}, ${active.title}, bắt đầu lúc ${timestamps.format(active.date)}, ${scores.format(active.score)} trên 10 điểm`}
              onChange={(event) => setIndex(Number(event.target.value) - 1)}
            />
          </div>
          <div className="stats-detail">
            <button
              type="button"
              className="ui-button ui-button-ghost"
              aria-label="Lượt trước"
              aria-disabled={index === 0}
              onClick={index > 0 ? () => setIndex(index - 1) : undefined}
            >
              <ChevronLeft size={19} aria-hidden="true" />
            </button>
            <div role="status" aria-atomic="true">
              <strong>{active.title}</strong>
              <p>
                {timestamps.format(active.date)} ·{' '}
                <b>{scores.format(active.score)}/10</b>
              </p>
            </div>
            <button
              type="button"
              className="ui-button ui-button-ghost"
              aria-label="Lượt sau"
              aria-disabled={index === last}
              onClick={index < last ? () => setIndex(index + 1) : undefined}
            >
              <ChevronRight size={19} aria-hidden="true" />
            </button>
          </div>
        </>
      )}
    </>
  )
}
