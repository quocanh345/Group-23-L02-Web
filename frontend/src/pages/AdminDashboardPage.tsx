import { useEffect, useState, type CSSProperties } from 'react'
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
  '7': '7 ngày gần nhất',
  '30': '30 ngày gần nhất',
}

const numberFormatter = new Intl.NumberFormat('vi-VN')

function formatNumber(value: number): string {
  return numberFormatter.format(value)
}

// Chuỗi ngày từ API đã theo múi giờ Asia/Ho_Chi_Minh dạng YYYY-MM-DD.
// Tách chuỗi trực tiếp thay vì new Date(...) để tránh lệch ngày do UTC.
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

// Làm tròn trần lên số nguyên chẵn >= 2 để vạch giữa (50%) luôn là số nguyên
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

  return 'Không thể tải dữ liệu thống kê. Vui lòng thử lại.'
}

export default function AdminDashboardPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const daysParam = pickOption(searchParams.get('days'), DAYS_LABELS) ?? '7'
  const days: AdminStatsDays = daysParam === '30' ? 30 : 7

  // Hai khối quản lý state và retry tách biệt hoàn toàn:
  // một API lỗi vẫn xem và tương tác bình thường với phần còn lại.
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
        if (active) {
          setOverviewLoading(false)
        }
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
        if (active) {
          setAiLoading(false)
        }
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

  function retryOverview() {
    setOverviewReloadKey((key) => key + 1)
  }

  function retryAiStats() {
    setAiReloadKey((key) => key + 1)
  }

  return (
    <section className="subjects-page admin-dashboard-page">
      <header className="admin-dashboard-heading">
        <div>
          <h1>Tổng quan quản trị</h1>
          <p>
            Theo dõi số liệu vận hành toàn hệ thống và lượt sử dụng AI theo giờ
            Việt Nam (GMT+7).
          </p>
        </div>

        <div className="admin-dashboard-controls">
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

      {/* KHỐI 1: TỔNG QUAN HỆ THỐNG & XU HƯỚNG ĐĂNG KÝ / LƯỢT NỘP */}
      <section
        className="admin-dashboard-section"
        aria-labelledby="admin-overview-title"
      >
        <div className="admin-section-header">
          <div>
            <h2 id="admin-overview-title">1. Tổng quan hệ thống</h2>
            <p className="admin-section-subtitle">
              Số liệu tích lũy toàn thời gian, phát sinh mới trong hôm nay và xu
              hướng hoạt động {days} ngày gần nhất.
            </p>
          </div>

          {overview && (
            <span className="admin-range-badge">
              Khoảng ngày: {formatFullDate(overview.from)} –{' '}
              {formatFullDate(overview.to)} ({overview.timezone})
            </span>
          )}
        </div>

        {overviewLoading ? (
          <div className="admin-block-status" role="status">
            <p>Đang tải số liệu tổng quan hệ thống...</p>
          </div>
        ) : overviewError ? (
          <div className="admin-block-status" role="alert">
            <p className="status-error">{overviewError}</p>
            <button
              type="button"
              className="admin-retry-button"
              onClick={retryOverview}
            >
              Thử lại phần tổng quan
            </button>
          </div>
        ) : overview ? (
          <OverviewContent data={overview} />
        ) : null}
      </section>

      {/* KHỐI 2: THỐNG KÊ & BIỂU ĐỒ LƯỢT SỬ DỤNG AI */}
      <section
        className="admin-dashboard-section"
        aria-labelledby="admin-ai-title"
      >
        <div className="admin-section-header">
          <div>
            <h2 id="admin-ai-title">2. Thống kê sử dụng AI</h2>
            <p className="admin-section-subtitle">
              Tổng hợp lượt sử dụng AI theo hạn mức (quota), số người dùng riêng
              biệt và phân loại chức năng trong {days} ngày gần nhất.
            </p>
          </div>

          {aiStats && (
            <span className="admin-range-badge">
              Khoảng ngày: {formatFullDate(aiStats.from)} –{' '}
              {formatFullDate(aiStats.to)} ({aiStats.timezone})
            </span>
          )}
        </div>

        {aiLoading ? (
          <div className="admin-block-status" role="status">
            <p>Đang tải thống kê lượt sử dụng AI...</p>
          </div>
        ) : aiError ? (
          <div className="admin-block-status" role="alert">
            <p className="status-error">{aiError}</p>
            <button
              type="button"
              className="admin-retry-button"
              onClick={retryAiStats}
            >
              Thử lại phần thống kê AI
            </button>
          </div>
        ) : aiStats ? (
          <AiUsageContent data={aiStats} />
        ) : null}
      </section>
    </section>
  )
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

  const kpiCards = [
    {
      label: 'Tổng người dùng',
      scope: 'Toàn thời gian',
      value: totals.userCount,
      unit: 'tài khoản',
      todayText: `Hôm nay (${formatShortDate(data.to)}): +${formatNumber(today.newUserCount)} mới`,
      hasNewToday: today.newUserCount > 0,
      linkTo: '/admin',
      linkLabel: 'Danh sách →',
    },
    {
      label: 'Tài khoản đang khóa',
      scope: 'Trạng thái hiện tại',
      value: totals.lockedUserCount,
      unit: 'tài khoản',
      todayText:
        totals.lockedUserCount > 0
          ? `Đang khóa ${formatNumber(totals.lockedUserCount)}/${formatNumber(totals.userCount)} tài khoản`
          : 'Không có tài khoản bị khóa',
      hasNewToday: false,
      isLockedWarn: totals.lockedUserCount > 0,
      linkTo: '/admin',
      linkLabel: 'Quản lý →',
    },
    {
      label: 'Môn học',
      scope: 'Toàn thời gian',
      value: totals.subjectCount,
      unit: 'môn',
      todayText: `Hôm nay: +${formatNumber(today.subjectCount)} môn mới`,
      hasNewToday: today.subjectCount > 0,
    },
    {
      label: 'Câu hỏi ngân hàng',
      scope: 'Toàn thời gian',
      value: totals.questionCount,
      unit: 'câu hỏi',
      todayText: `Hôm nay: +${formatNumber(today.questionCount)} câu mới`,
      hasNewToday: today.questionCount > 0,
    },
    {
      label: 'Bộ đề',
      scope: 'Toàn thời gian',
      value: totals.questionSetCount,
      unit: 'bộ đề',
      todayText: `Hôm nay: +${formatNumber(today.questionSetCount)} đề mới`,
      hasNewToday: today.questionSetCount > 0,
    },
    {
      label: 'Lượt làm bài đã nộp',
      scope: 'Toàn thời gian',
      value: totals.submittedAttemptCount,
      unit: 'lượt nộp',
      todayText: `Hôm nay: +${formatNumber(today.submittedAttemptCount)} lượt nộp`,
      hasNewToday: today.submittedAttemptCount > 0,
    },
  ]

  const columnsStyle = {
    '--chart-cols': String(daily.length),
  } as CSSProperties

  return (
    <>
      <p className="admin-kpi-legend">
        <span>
          <strong>Số lớn:</strong> Tổng tích lũy toàn thời gian (riêng tài khoản
          khóa là trạng thái hiện tại).
        </span>
        <span>
          <strong>Nhãn dưới:</strong> Số phát sinh mới trong ngày hôm nay (
          {formatFullDate(data.to)}, 00:00–24:00 giờ VN). Lượt làm bài chỉ tính
          các lượt đã nộp.
        </span>
      </p>

      <div className="admin-kpi-grid">
        {kpiCards.map((card) => (
          <div key={card.label} className="admin-kpi-card">
            <div className="admin-kpi-top">
              <span className="admin-kpi-label">{card.label}</span>
              <span className="admin-kpi-scope">{card.scope}</span>
            </div>

            <div className="admin-kpi-value">{formatNumber(card.value)}</div>

            <div className="admin-kpi-footer">
              <span
                className={
                  card.isLockedWarn
                    ? 'admin-today-pill locked-warn'
                    : card.hasNewToday
                      ? 'admin-today-pill has-new'
                      : 'admin-today-pill'
                }
              >
                {card.todayText}
              </span>

              {card.linkTo && card.linkLabel && (
                <Link to={card.linkTo} className="admin-kpi-inline-link">
                  {card.linkLabel}
                </Link>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="admin-chart-box">
        <div className="admin-chart-header">
          <div>
            <h3>
              Xu hướng đăng ký mới và lượt bài đã nộp ({days} ngày gần nhất)
            </h3>
            <p className="admin-chart-caption">
              Đơn vị: số tài khoản đăng ký mới / ngày và số lượt bài đã nộp /
              ngày · Tổng trong kỳ:{' '}
              <strong>{formatNumber(periodNewUsers)}</strong> đăng ký mới,{' '}
              <strong>{formatNumber(periodSubmittedAttempts)}</strong> lượt nộp
              ({formatFullDate(data.from)} – {formatFullDate(data.to)}).
            </p>
          </div>

          <div className="admin-chart-legend" aria-label="Chú giải biểu đồ">
            <span className="admin-legend-item">
              <span
                className="admin-legend-dot admin-color-users"
                aria-hidden="true"
              />
              Đăng ký mới (tài khoản)
            </span>
            <span className="admin-legend-item">
              <span
                className="admin-legend-dot admin-color-attempts"
                aria-hidden="true"
              />
              Lượt bài đã nộp (lượt)
            </span>
          </div>
        </div>

        {isTrendEmpty && (
          <p className="admin-chart-empty" role="status">
            Chưa có tài khoản đăng ký mới hoặc lượt bài đã nộp nào trong {days}{' '}
            ngày qua ({formatFullDate(data.from)} – {formatFullDate(data.to)}).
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
                aria-label={`Biểu đồ xu hướng đăng ký mới và lượt bài đã nộp từ ${formatFullDate(data.from)} đến ${formatFullDate(data.to)}`}
              >
                {daily.map((item, index) => {
                  const userHeight =
                    item.newUserCount > 0
                      ? Math.max(3, (item.newUserCount / axisMax) * 100)
                      : 0
                  const attemptHeight =
                    item.submittedAttemptCount > 0
                      ? Math.max(
                          3,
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
                      title={`${formatFullDate(item.date)}: ${formatNumber(item.newUserCount)} đăng ký mới, ${formatNumber(item.submittedAttemptCount)} lượt bài đã nộp`}
                    >
                      <div className="admin-chart-bars-area">
                        <div
                          className="admin-bar-pair-item admin-color-users"
                          style={{ height: `${userHeight}%` }}
                        />
                        <div
                          className="admin-bar-pair-item admin-color-attempts"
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
          <summary>Xem bảng số liệu chi tiết từng ngày ({days} ngày)</summary>
          <div className="admin-chart-details-body">
            <div className="stats-table-wrapper">
              <table className="stats-table">
                <thead>
                  <tr>
                    <th>Ngày (GMT+7)</th>
                    <th>Đăng ký mới (tài khoản)</th>
                    <th>Lượt bài đã nộp (lượt)</th>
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
      label: 'Sinh câu hỏi từ tài liệu',
      codeLabel: 'generate',
      count: byAction.generate,
      colorClass: 'admin-color-generate',
    },
    {
      key: 'solve',
      label: 'Giải câu hỏi & giải thích',
      codeLabel: 'solve',
      count: byAction.solve,
      colorClass: 'admin-color-solve',
    },
    {
      key: 'review',
      label: 'Tạo đề ôn tập từ câu sai',
      codeLabel: 'review',
      count: byAction.review,
      colorClass: 'admin-color-review',
    },
  ]

  const columnsStyle = {
    '--chart-cols': String(daily.length),
  } as CSSProperties

  return (
    <>
      <p className="admin-unit-note">
        <strong>Chú thích đơn vị:</strong> Số liệu dưới đây đếm{' '}
        <strong>lượt sử dụng AI đã ghi nhận theo hạn mức (quota)</strong> trong
        khoảng <strong>{formatFullDate(data.from)}</strong> –{' '}
        <strong>{formatFullDate(data.to)}</strong> (00:00–24:00 giờ Việt Nam).
        Mỗi yêu cầu gọi AI thành công có trừ quota tính là{' '}
        <strong>1 lượt</strong>; không tính thao tác đọc lại cache hoặc yêu cầu
        lỗi; không biểu diễn số token, chi phí hay số lượng câu hỏi đã
        sinh/giải.
      </p>

      <div className="admin-ai-summary-grid">
        <div className="admin-kpi-card">
          <div className="admin-kpi-top">
            <span className="admin-kpi-label">Tổng lượt sử dụng AI</span>
            <span className="admin-kpi-scope">{days} ngày qua</span>
          </div>
          <div className="admin-kpi-value">{formatNumber(usageCount)} lượt</div>
          <div className="admin-kpi-footer">
            <span
              className={
                (todayItem?.usageCount ?? 0) > 0
                  ? 'admin-today-pill has-new'
                  : 'admin-today-pill'
              }
            >
              Hôm nay ({formatShortDate(data.to)}):{' '}
              {formatNumber(todayItem?.usageCount ?? 0)} lượt
            </span>
          </div>
        </div>

        <div className="admin-kpi-card">
          <div className="admin-kpi-top">
            <span className="admin-kpi-label">Số người dùng AI</span>
            <span className="admin-kpi-scope">{days} ngày qua</span>
          </div>
          <div className="admin-kpi-value">
            {formatNumber(uniqueUserCount)} người
          </div>
          <div className="admin-kpi-footer">
            <span className="admin-today-pill">
              Hôm nay: {formatNumber(todayItem?.uniqueUserCount ?? 0)} người
              dùng riêng biệt
            </span>
          </div>
        </div>

        <div className="admin-kpi-card">
          <div className="admin-kpi-top">
            <span className="admin-kpi-label">Trung bình trong kỳ</span>
            <span className="admin-kpi-scope">{days} ngày qua</span>
          </div>
          <div className="admin-kpi-value">
            {(usageCount / days).toLocaleString('vi-VN', {
              maximumFractionDigits: 1,
            })}{' '}
            lượt/ngày
          </div>
          <div className="admin-kpi-footer">
            <span className="admin-today-pill">
              Một tài khoản dùng nhiều ngày chỉ tính 1 người trong kỳ
            </span>
          </div>
        </div>
      </div>

      <div className="admin-action-breakdown">
        <h3>Phân loại theo chức năng AI ({days} ngày gần nhất)</h3>
        <p className="admin-chart-caption">
          Tỉ trọng từng nhóm chức năng trên tổng số{' '}
          <strong>{formatNumber(usageCount)}</strong> lượt AI trong khoảng{' '}
          {formatFullDate(data.from)} – {formatFullDate(data.to)}.
        </p>

        <div className="admin-action-list">
          {actionItems.map((item) => {
            const percentText = formatPercent(item.count, usageCount)

            return (
              <div key={item.key} className="admin-action-item">
                <div className="admin-action-item-head">
                  <span className="admin-action-name">
                    <span
                      className={`admin-legend-dot ${item.colorClass}`}
                      aria-hidden="true"
                    />
                    {item.label}
                  </span>
                  <span className="admin-action-count">
                    {formatNumber(item.count)}
                  </span>
                </div>

                <div className="admin-action-meta">
                  <span>Nhóm: {item.codeLabel}</span>
                  <span>{percentText} tổng lượt</span>
                </div>

                <div className="admin-action-bar" aria-hidden="true">
                  <span
                    className={item.colorClass}
                    style={{ width: percentText }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <div className="admin-chart-box">
        <div className="admin-chart-header">
          <div>
            <h3>Biểu đồ lượt sử dụng AI theo ngày ({days} ngày gần nhất)</h3>
            <p className="admin-chart-caption">
              Đơn vị trục tung: lượt sử dụng AI theo quota / ngày (cột chồng
              theo 3 chức năng). Di chuột vào từng ngày để xem số người dùng AI
              trong ngày đó.
            </p>
          </div>

          <div
            className="admin-chart-legend"
            aria-label="Chú giải chức năng AI"
          >
            {actionItems.map((item) => (
              <span key={item.key} className="admin-legend-item">
                <span
                  className={`admin-legend-dot ${item.colorClass}`}
                  aria-hidden="true"
                />
                {item.label}
              </span>
            ))}
          </div>
        </div>

        {usageCount === 0 && (
          <p className="admin-chart-empty" role="status">
            Chưa ghi nhận lượt sử dụng AI nào trong {days} ngày qua (
            {formatFullDate(data.from)} – {formatFullDate(data.to)}).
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
                      title={`${formatFullDate(item.date)} — Tổng: ${formatNumber(item.usageCount)} lượt AI · ${formatNumber(item.uniqueUserCount)} người dùng (Sinh câu: ${formatNumber(item.byAction.generate)}, Giải câu: ${formatNumber(item.byAction.solve)}, Ôn tập: ${formatNumber(item.byAction.review)})`}
                    >
                      <div className="admin-chart-bars-area">
                        <div className="admin-bar-stack">
                          {generateHeight > 0 && (
                            <div
                              className="admin-bar-segment admin-color-generate"
                              style={{ height: `${generateHeight}%` }}
                            />
                          )}
                          {solveHeight > 0 && (
                            <div
                              className="admin-bar-segment admin-color-solve"
                              style={{ height: `${solveHeight}%` }}
                            />
                          )}
                          {reviewHeight > 0 && (
                            <div
                              className="admin-bar-segment admin-color-review"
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

        <details className="admin-chart-details">
          <summary>
            Xem bảng đối chiếu số liệu AI từng ngày ({days} ngày)
          </summary>
          <div className="admin-chart-details-body">
            <div className="stats-table-wrapper">
              <table className="stats-table">
                <thead>
                  <tr>
                    <th>Ngày (GMT+7)</th>
                    <th>Tổng lượt AI</th>
                    <th>Số người dùng</th>
                    <th>Sinh câu (generate)</th>
                    <th>Giải câu (solve)</th>
                    <th>Ôn tập (review)</th>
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
