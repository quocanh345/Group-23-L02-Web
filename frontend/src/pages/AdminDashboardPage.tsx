import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { adminApi } from '../api/admin'
import { ApiError } from '../api/client'
import type {
  AdminAiUsageDays,
  AdminAiUsageStats,
  AdminOverviewStats,
  AdminStatsDays,
} from '../api/types'
import { pickOption, withChanges } from '../utils/searchParams'
import './AdminDashboardPage.css'

type DaysParam = '7' | '30'

const DAYS_LABELS: Record<DaysParam, string> = {
  '7': '7 ngày',
  '30': '30 ngày',
}

const numberFormatter = new Intl.NumberFormat('vi-VN')

function formatNumber(value: number): string {
  return numberFormatter.format(value)
}

function formatFullDate(dateStr: string): string {
  const parts = dateStr.split('-')
  if (parts.length !== 3) return dateStr
  return `${parts[2]}/${parts[1]}/${parts[0]}`
}

function formatShortDate(dateStr: string): string {
  const parts = dateStr.split('-')
  if (parts.length !== 3) return dateStr
  return `${parts[2]}/${parts[1]}`
}

function getEvenAxisMax(rawMax: number): number {
  return Math.max(2, Math.ceil(rawMax / 2) * 2)
}

function shouldShowXAxisLabel(
  index: number,
  total: number,
  days: AdminAiUsageDays,
): boolean {
  if (days <= 7) return true
  if (index === 0 || index === total - 1) return true
  return index % 4 === 0 && total - 1 - index >= 2
}

function formatPercent(part: number, total: number): string {
  if (total <= 0) return '0%'
  return `${Math.round((part / total) * 100)}%`
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) {
      return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
    }
    if (error.status === 403) {
      return 'Bạn không có quyền truy cập thống kê quản trị.'
    }
    return error.message
  }
  return 'Không thể tải dữ liệu thống kê.'
}

export default function AdminDashboardPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const daysParam = pickOption(searchParams.get('days'), DAYS_LABELS) ?? '7'
  const days: AdminStatsDays = daysParam === '30' ? 30 : 7

  const [overview, setOverview] = useState<AdminOverviewStats | null>(null)
  const [overviewLoading, setOverviewLoading] = useState(true)
  const [overviewError, setOverviewError] = useState('')
  const [overviewReloadKey, setOverviewReloadKey] = useState(0)

  const [aiStats, setAiStats] = useState<AdminAiUsageStats | null>(null)
  const [aiLoading, setAiLoading] = useState(true)
  const [aiError, setAiError] = useState('')
  const [aiReloadKey, setAiReloadKey] = useState(0)

  useEffect(() => {
    let active = true

    async function loadOverview() {
      setOverviewLoading(true)
      setOverviewError('')

      try {
        const response = await adminApi.getOverviewStats({ days })
        if (!active) return
        setOverview(response.data)
      } catch (err) {
        if (!active) return
        setOverview(null)
        setOverviewError(getErrorMessage(err))
      } finally {
        if (active) setOverviewLoading(false)
      }
    }

    void loadOverview()
    return () => {
      active = false
    }
  }, [days, overviewReloadKey])

  useEffect(() => {
    let active = true

    async function loadAiStats() {
      setAiLoading(true)
      setAiError('')

      try {
        const response = await adminApi.getAiUsageStats({ days })
        if (!active) return
        setAiStats(response.data)
      } catch (err) {
        if (!active) return
        setAiStats(null)
        setAiError(getErrorMessage(err))
      } finally {
        if (active) setAiLoading(false)
      }
    }

    void loadAiStats()
    return () => {
      active = false
    }
  }, [days, aiReloadKey])

  function handleChangeDays(nextDays: DaysParam) {
    setSearchParams(
      (current) =>
        withChanges(current, {
          days: nextDays === '7' ? undefined : nextDays,
        }),
      { replace: true },
    )
  }

  const rangeFrom = overview?.from ?? aiStats?.from
  const rangeTo = overview?.to ?? aiStats?.to

  return (
    <section className="subjects-page admin-dashboard-page">
      <header className="admin-hero">
        <div className="admin-hero-title">
          <h1>Tổng quan quản trị</h1>
          <span className="admin-hero-meta">
            {rangeFrom && rangeTo
              ? `${formatFullDate(rangeFrom)} – ${formatFullDate(rangeTo)} · Giờ Việt Nam (GMT+7)`
              : `Thống kê ${days} ngày gần nhất · Giờ Việt Nam (GMT+7)`}
          </span>
        </div>

        <div className="admin-hero-controls">
          <div
            className="admin-days-tabs"
            role="group"
            aria-label="Chọn khoảng ngày thống kê"
          >
            {(['7', '30'] as const).map((option) => (
              <button
                key={option}
                type="button"
                className={daysParam === option ? 'active' : undefined}
                aria-pressed={daysParam === option}
                onClick={() => handleChangeDays(option)}
              >
                {DAYS_LABELS[option]}
              </button>
            ))}
          </div>

          <Link to="/admin" className="admin-users-link">
            Quản lý người dùng →
          </Link>
        </div>
      </header>

      {/* KHỐI 1: TOÀN HỆ THỐNG */}
      <section className="admin-section" aria-labelledby="admin-overview-title">
        <div className="admin-section-head">
          <h2 id="admin-overview-title">Toàn hệ thống</h2>
        </div>

        {overviewLoading ? (
          <div role="status" aria-label="Đang tải tổng quan hệ thống">
            <div className="admin-skeleton-grid">
              <div className="admin-skeleton-box" />
              <div className="admin-skeleton-box" />
              <div className="admin-skeleton-box" />
              <div className="admin-skeleton-box" />
              <div className="admin-skeleton-box" />
              <div className="admin-skeleton-box" />
            </div>
            <div className="admin-skeleton-box admin-skeleton-chart" />
          </div>
        ) : overviewError ? (
          <div className="admin-error-box" role="alert">
            <p className="status-error">{overviewError}</p>
            <button
              type="button"
              className="admin-retry-button"
              onClick={() => setOverviewReloadKey((k) => k + 1)}
            >
              Thử lại
            </button>
          </div>
        ) : overview ? (
          <OverviewContent data={overview} />
        ) : null}
      </section>

      {/* KHỐI 2: SỬ DỤNG AI */}
      <section className="admin-section" aria-labelledby="admin-ai-title">
        <div className="admin-section-head">
          <h2 id="admin-ai-title">Sử dụng AI ({days} ngày)</h2>
          <span className="admin-subtle-tag">
            Đơn vị: lượt quota AI
            {aiStats
              ? ` · ${formatShortDate(aiStats.from)} – ${formatFullDate(aiStats.to)}`
              : ''}
          </span>
        </div>

        {aiLoading ? (
          <div role="status" aria-label="Đang tải thống kê AI">
            <div className="admin-skeleton-grid">
              <div className="admin-skeleton-box" />
              <div className="admin-skeleton-box" />
              <div className="admin-skeleton-box" />
            </div>
            <div className="admin-skeleton-box admin-skeleton-chart" />
          </div>
        ) : aiError ? (
          <div className="admin-error-box" role="alert">
            <p className="status-error">{aiError}</p>
            <button
              type="button"
              className="admin-retry-button"
              onClick={() => setAiReloadKey((k) => k + 1)}
            >
              Thử lại
            </button>
          </div>
        ) : aiStats ? (
          <AiUsageContent data={aiStats} />
        ) : null}
      </section>
    </section>
  )
}

interface KpiItem {
  label: string
  value: number
  subText: string
  subVariant?: 'positive' | 'alert'
  tone: string
  icon: ReactNode
  linkTo?: string
}

function OverviewContent({ data }: { data: AdminOverviewStats }) {
  const { totals, today, daily, days } = data

  const periodNewUsers = daily.reduce((sum, item) => sum + item.newUserCount, 0)
  const periodSubmittedAttempts = daily.reduce(
    (sum, item) => sum + item.submittedAttemptCount,
    0,
  )

  const rawMax = Math.max(
    0,
    ...daily.flatMap((item) => [item.newUserCount, item.submittedAttemptCount]),
  )
  const axisMax = getEvenAxisMax(rawMax)
  const isTrendEmpty = periodNewUsers === 0 && periodSubmittedAttempts === 0

  const kpiCards: KpiItem[] = [
    {
      label: 'Người dùng',
      value: totals.userCount,
      subText: `+${formatNumber(today.newUserCount)} hôm nay`,
      subVariant: today.newUserCount > 0 ? 'positive' : undefined,
      tone: 'tone-purple',
      linkTo: '/admin',
      icon: (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      ),
    },
    {
      label: 'Tài khoản khóa',
      value: totals.lockedUserCount,
      subText:
        totals.lockedUserCount > 0 ? 'Đang khóa hiện tại' : '0 đang khóa',
      subVariant: totals.lockedUserCount > 0 ? 'alert' : undefined,
      tone: 'tone-rose',
      linkTo: '/admin',
      icon: (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <rect x="3" y="11" width="18" height="11" rx="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
      ),
    },
    {
      label: 'Môn học',
      value: totals.subjectCount,
      subText: `+${formatNumber(today.subjectCount)} hôm nay`,
      subVariant: today.subjectCount > 0 ? 'positive' : undefined,
      tone: 'tone-blue',
      icon: (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
        </svg>
      ),
    },
    {
      label: 'Câu hỏi',
      value: totals.questionCount,
      subText: `+${formatNumber(today.questionCount)} hôm nay`,
      subVariant: today.questionCount > 0 ? 'positive' : undefined,
      tone: 'tone-amber',
      icon: (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <circle cx="12" cy="12" r="10" />
          <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
          <line x1="12" y1="17" x2="12.01" y2="17" />
        </svg>
      ),
    },
    {
      label: 'Bộ đề',
      value: totals.questionSetCount,
      subText: `+${formatNumber(today.questionSetCount)} hôm nay`,
      subVariant: today.questionSetCount > 0 ? 'positive' : undefined,
      tone: 'tone-indigo',
      icon: (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="8" y1="13" x2="16" y2="13" />
          <line x1="8" y1="17" x2="13" y2="17" />
        </svg>
      ),
    },
    {
      label: 'Lượt thi đã nộp',
      value: totals.submittedAttemptCount,
      subText: `+${formatNumber(today.submittedAttemptCount)} hôm nay`,
      subVariant: today.submittedAttemptCount > 0 ? 'positive' : undefined,
      tone: 'tone-emerald',
      icon: (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
          <polyline points="22 4 12 14.01 9 11.01" />
        </svg>
      ),
    },
  ]

  const columnsStyle = {
    '--chart-cols': String(daily.length),
  } as CSSProperties

  return (
    <>
      <div className="admin-kpi-grid">
        {kpiCards.map((card) => (
          <div key={card.label} className="admin-kpi-card">
            <div className={`admin-kpi-icon ${card.tone}`} aria-hidden="true">
              {card.icon}
            </div>

            <div className="admin-kpi-body">
              <div className="admin-kpi-label-row">
                <span className="admin-kpi-label">{card.label}</span>
                {card.linkTo && (
                  <Link to={card.linkTo} className="admin-kpi-mini-link">
                    Xem →
                  </Link>
                )}
              </div>

              <strong className="admin-kpi-value">
                {formatNumber(card.value)}
              </strong>

              <span
                className={
                  card.subVariant === 'alert'
                    ? 'admin-kpi-sub is-alert'
                    : card.subVariant === 'positive'
                      ? 'admin-kpi-sub is-positive'
                      : 'admin-kpi-sub'
                }
              >
                {card.subText}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="admin-chart-card">
        <div className="admin-chart-top">
          <div className="admin-chart-title">
            <h3>Xu hướng hoạt động ({days} ngày)</h3>
            <span className="admin-chart-summary">
              Tổng kỳ: <strong>{formatNumber(periodNewUsers)}</strong> tài khoản
              mới · <strong>{formatNumber(periodSubmittedAttempts)}</strong>{' '}
              lượt nộp ({formatShortDate(data.from)} – {formatFullDate(data.to)}
              )
            </span>
          </div>

          <div className="admin-chart-legend" aria-label="Chú giải biểu đồ">
            <span className="admin-legend-item">
              <span className="admin-dot series-users" aria-hidden="true" />
              Đăng ký mới (tài khoản)
            </span>
            <span className="admin-legend-item">
              <span className="admin-dot series-attempts" aria-hidden="true" />
              Lượt đã nộp (lượt)
            </span>
          </div>
        </div>

        {isTrendEmpty && (
          <p className="admin-empty-banner" role="status">
            Chưa phát sinh đăng ký mới hoặc lượt nộp bài trong {days} ngày qua.
          </p>
        )}

        <div className="admin-chart-scroll">
          <div
            className={
              days === 30 ? 'admin-chart-layout days-30' : 'admin-chart-layout'
            }
          >
            <div className="admin-chart-yaxis" aria-hidden="true">
              <span>{formatNumber(axisMax)}</span>
              <span>{formatNumber(axisMax / 2)}</span>
              <span>0</span>
            </div>

            <div className="admin-chart-stage">
              <div className="admin-chart-gridlines" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>

              <div
                className="admin-chart-columns"
                style={columnsStyle}
                role="img"
                aria-label={`Biểu đồ đăng ký mới và lượt bài đã nộp từ ${formatFullDate(data.from)} đến ${formatFullDate(data.to)}`}
              >
                {daily.map((item, index) => {
                  const userHeight =
                    item.newUserCount > 0
                      ? Math.max(4, (item.newUserCount / axisMax) * 100)
                      : 0
                  const attemptHeight =
                    item.submittedAttemptCount > 0
                      ? Math.max(
                          4,
                          (item.submittedAttemptCount / axisMax) * 100,
                        )
                      : 0
                  const isToday = item.date === data.to
                  const showLabel = shouldShowXAxisLabel(
                    index,
                    daily.length,
                    days,
                  )

                  return (
                    <div
                      key={item.date}
                      className="admin-chart-col"
                      title={`${formatFullDate(item.date)}: ${formatNumber(item.newUserCount)} đăng ký mới · ${formatNumber(item.submittedAttemptCount)} lượt nộp`}
                    >
                      <div className="admin-chart-bars-area">
                        <div
                          className="admin-bar-pair-item series-users"
                          style={{ height: `${userHeight}%` }}
                        />
                        <div
                          className="admin-bar-pair-item series-attempts"
                          style={{ height: `${attemptHeight}%` }}
                        />
                      </div>

                      <span
                        className={
                          isToday
                            ? 'admin-chart-xlabel is-today'
                            : 'admin-chart-xlabel'
                        }
                      >
                        {showLabel ? formatShortDate(item.date) : '·'}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>

        <details className="admin-chart-details">
          <summary>Bảng số liệu theo ngày ({days} ngày)</summary>
          <div className="admin-chart-details-body">
            <div className="stats-table-wrapper">
              <table className="stats-table">
                <thead>
                  <tr>
                    <th>Ngày (GMT+7)</th>
                    <th>Đăng ký mới</th>
                    <th>Lượt đã nộp</th>
                  </tr>
                </thead>
                <tbody>
                  {daily.map((item) => (
                    <tr key={item.date}>
                      <td>
                        {formatFullDate(item.date)}
                        {item.date === data.to ? ' (Hôm nay)' : ''}
                      </td>
                      <td>{formatNumber(item.newUserCount)}</td>
                      <td>{formatNumber(item.submittedAttemptCount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </details>
      </div>
    </>
  )
}

function AiUsageContent({ data }: { data: AdminAiUsageStats }) {
  const { usageCount, uniqueUserCount, byAction, daily, days } = data
  const todayItem = daily[daily.length - 1]

  const rawMax = Math.max(0, ...daily.map((item) => item.usageCount))
  const axisMax = getEvenAxisMax(rawMax)

  const actionItems = [
    {
      key: 'generate',
      label: 'Sinh câu hỏi',
      count: byAction.generate,
      seriesClass: 'series-generate',
    },
    {
      key: 'solve',
      label: 'Giải câu hỏi',
      count: byAction.solve,
      seriesClass: 'series-solve',
    },
    {
      key: 'review',
      label: 'Ôn tập câu sai',
      count: byAction.review,
      seriesClass: 'series-review',
    },
  ]

  const columnsStyle = {
    '--chart-cols': String(daily.length),
  } as CSSProperties

  return (
    <>
      <div className="admin-ai-top">
        <div className="admin-ai-metrics">
          <div className="admin-ai-stat-card highlight">
            <span className="admin-kpi-label">Tổng lượt AI</span>
            <strong className="admin-kpi-value">
              {formatNumber(usageCount)}
            </strong>
            <span className="admin-kpi-sub">
              Hôm nay: {formatNumber(todayItem?.usageCount ?? 0)} lượt
            </span>
          </div>

          <div className="admin-ai-stat-card">
            <span className="admin-kpi-label">Người dùng AI</span>
            <strong className="admin-kpi-value">
              {formatNumber(uniqueUserCount)}
            </strong>
            <span className="admin-kpi-sub">
              Hôm nay: {formatNumber(todayItem?.uniqueUserCount ?? 0)} người
            </span>
          </div>
        </div>

        <div className="admin-ai-breakdown-card">
          <div className="admin-breakdown-head">
            <h3>Phân loại chức năng</h3>
            <span className="admin-chart-summary">
              {formatNumber(usageCount)} lượt trong {days} ngày
            </span>
          </div>

          <div className="admin-stacked-meter" aria-hidden="true">
            {actionItems.map((item) =>
              item.count > 0 ? (
                <span
                  key={item.key}
                  className={item.seriesClass}
                  style={{
                    width: `${(item.count / Math.max(1, usageCount)) * 100}%`,
                  }}
                />
              ) : null,
            )}
          </div>

          <div className="admin-breakdown-items">
            {actionItems.map((item) => (
              <div key={item.key} className="admin-breakdown-item">
                <span className="admin-breakdown-label">
                  <span
                    className={`admin-dot ${item.seriesClass}`}
                    aria-hidden="true"
                  />
                  {item.label}
                </span>
                <div className="admin-breakdown-num">
                  <strong>{formatNumber(item.count)}</strong>
                  <small>{formatPercent(item.count, usageCount)}</small>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="admin-chart-card">
        <div className="admin-chart-top">
          <div className="admin-chart-title">
            <h3>Lượt AI theo ngày ({days} ngày)</h3>
            <span className="admin-chart-summary">
            </span>
          </div>

          <div
            className="admin-chart-legend"
            aria-label="Chú giải chức năng AI"
          >
            {actionItems.map((item) => (
              <span key={item.key} className="admin-legend-item">
                <span
                  className={`admin-dot ${item.seriesClass}`}
                  aria-hidden="true"
                />
                {item.label}
              </span>
            ))}
          </div>
        </div>

        {usageCount === 0 && (
          <p className="admin-empty-banner" role="status">
            Chưa ghi nhận lượt sử dụng AI nào trong {days} ngày qua.
          </p>
        )}

        <div className="admin-chart-scroll">
          <div
            className={
              days === 30 ? 'admin-chart-layout days-30' : 'admin-chart-layout'
            }
          >
            <div className="admin-chart-yaxis" aria-hidden="true">
              <span>{formatNumber(axisMax)}</span>
              <span>{formatNumber(axisMax / 2)}</span>
              <span>0</span>
            </div>

            <div className="admin-chart-stage">
              <div className="admin-chart-gridlines" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>

              <div
                className="admin-chart-columns"
                style={columnsStyle}
                role="img"
                aria-label={`Biểu đồ lượt sử dụng AI theo ngày từ ${formatFullDate(data.from)} đến ${formatFullDate(data.to)}`}
              >
                {daily.map((item, index) => {
                  const generateHeight =
                    item.byAction.generate > 0
                      ? (item.byAction.generate / axisMax) * 100
                      : 0
                  const solveHeight =
                    item.byAction.solve > 0
                      ? (item.byAction.solve / axisMax) * 100
                      : 0
                  const reviewHeight =
                    item.byAction.review > 0
                      ? (item.byAction.review / axisMax) * 100
                      : 0

                  const isToday = item.date === data.to
                  const showLabel = shouldShowXAxisLabel(
                    index,
                    daily.length,
                    days,
                  )

                  return (
                    <div
                      key={item.date}
                      className="admin-chart-col"
                      title={`${formatFullDate(item.date)} — ${formatNumber(item.usageCount)} lượt · ${formatNumber(item.uniqueUserCount)} người dùng (Sinh câu: ${formatNumber(item.byAction.generate)}, Giải câu: ${formatNumber(item.byAction.solve)}, Ôn tập: ${formatNumber(item.byAction.review)})`}
                    >
                      <div className="admin-chart-bars-area">
                        <div className="admin-bar-stack">
                          {generateHeight > 0 && (
                            <div
                              className="admin-bar-segment series-generate"
                              style={{ height: `${generateHeight}%` }}
                            />
                          )}
                          {solveHeight > 0 && (
                            <div
                              className="admin-bar-segment series-solve"
                              style={{ height: `${solveHeight}%` }}
                            />
                          )}
                          {reviewHeight > 0 && (
                            <div
                              className="admin-bar-segment series-review"
                              style={{ height: `${reviewHeight}%` }}
                            />
                          )}
                        </div>
                      </div>

                      <span
                        className={
                          isToday
                            ? 'admin-chart-xlabel is-today'
                            : 'admin-chart-xlabel'
                        }
                      >
                        {showLabel ? formatShortDate(item.date) : '·'}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>

        <p className="admin-unit-footnote">
          * 1 lượt = 1 yêu cầu gọi AI thành công có trừ quota ngày (không tính
          đọc cache hoặc lỗi; không phải số token hay số câu hỏi).
        </p>

        <details className="admin-chart-details">
          <summary>Bảng số liệu AI theo ngày ({days} ngày)</summary>
          <div className="admin-chart-details-body">
            <div className="stats-table-wrapper">
              <table className="stats-table">
                <thead>
                  <tr>
                    <th>Ngày (GMT+7)</th>
                    <th>Tổng lượt</th>
                    <th>Người dùng</th>
                    <th>Sinh câu</th>
                    <th>Giải câu</th>
                    <th>Ôn tập</th>
                  </tr>
                </thead>
                <tbody>
                  {daily.map((item) => (
                    <tr key={item.date}>
                      <td>
                        {formatFullDate(item.date)}
                        {item.date === data.to ? ' (Hôm nay)' : ''}
                      </td>
                      <td>{formatNumber(item.usageCount)}</td>
                      <td>{formatNumber(item.uniqueUserCount)}</td>
                      <td>{formatNumber(item.byAction.generate)}</td>
                      <td>{formatNumber(item.byAction.solve)}</td>
                      <td>{formatNumber(item.byAction.review)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </details>
      </div>
    </>
  )
}
