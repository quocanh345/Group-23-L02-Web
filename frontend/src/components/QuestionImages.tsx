import { useEffect, useRef, useState } from 'react'
import { questionsApi } from '../api/questions'
import type { QuestionImage } from '../api/types'
import './QuestionImages.css'

const ZOOM_MIN = 1
const ZOOM_MAX = 3
const ZOOM_STEP = 0.5

interface ZoomPreview {
  url: string
  alt: string
  title: string
}

interface ImageLoadState {
  requestKey: string
  url: string | null
  error: string
}

interface QuestionImageItemProps {
  image: QuestionImage
  index: number
  total: number
  questionLabel?: string
  shouldLoad: boolean
  onZoom: (preview: ZoomPreview) => void
}

function QuestionImageItem({
  image,
  index,
  total,
  questionLabel,
  shouldLoad,
  onZoom,
}: QuestionImageItemProps) {
  const [retryKey, setRetryKey] = useState(0)
  const requestKey = `${image.id}:${retryKey}`
  const [state, setState] = useState<ImageLoadState | null>(null)

  useEffect(() => {
    if (!shouldLoad) return

    let active = true
    let objectUrl: string | null = null
    const controller = new AbortController()

    questionsApi
      .getImageBlob(image.id, controller.signal)
      .then((blob) => {
        if (!active) return

        objectUrl = URL.createObjectURL(blob)
        setState({
          requestKey,
          url: objectUrl,
          error: '',
        })
      })
      .catch((err: unknown) => {
        if (!active || controller.signal.aborted) return

        setState({
          requestKey,
          url: null,
          error:
            err instanceof Error ? err.message : 'Không thể tải hình minh họa.',
        })
      })

    return () => {
      active = false
      controller.abort()
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl)
      }
    }
  }, [image.id, requestKey, shouldLoad])

  const isCurrent = state?.requestKey === requestKey
  const loading = !shouldLoad || !isCurrent
  const error = isCurrent ? state.error : ''
  const imageUrl = isCurrent ? state.url : null

  const shortTitle = total > 1 ? `Hình ${index + 1}/${total}` : 'Hình minh họa'
  const dialogTitle = questionLabel
    ? `${shortTitle} · ${questionLabel}`
    : shortTitle
  const alt = questionLabel
    ? `Hình minh họa ${index + 1} của ${questionLabel}`
    : `Hình minh họa ${index + 1}`

  if (loading) {
    return (
      <div className="question-image-placeholder" role="status">
        <span>Đang tải {shortTitle.toLowerCase()}...</span>
      </div>
    )
  }

  if (error || !imageUrl) {
    return (
      <div className="question-image-error" role="status">
        <p className="question-image-error-title">
          Không thể tải {shortTitle.toLowerCase()}
        </p>
        <p className="question-image-error-detail">
          {error || 'Hình minh họa bị lỗi hoặc không khả dụng.'}
        </p>
        <button
          type="button"
          className="question-image-retry"
          onClick={() => setRetryKey((value) => value + 1)}
        >
          Thử lại
        </button>
      </div>
    )
  }

  return (
    <figure className="question-image-figure">
      <button
        type="button"
        className="question-image-trigger"
        aria-label={`Phóng to ${alt}`}
        onClick={() =>
          onZoom({
            url: imageUrl,
            alt,
            title: dialogTitle,
          })
        }
      >
        <img
          src={imageUrl}
          alt={alt}
          className="question-image-img"
          onError={() =>
            setState({
              requestKey,
              url: null,
              error: 'Hình minh họa bị lỗi định dạng.',
            })
          }
        />
        <span className="question-image-zoom-hint" aria-hidden="true">
          {total > 1 ? `${shortTitle} · Chạm để phóng to` : 'Chạm để phóng to'}
        </span>
      </button>
    </figure>
  )
}

interface QuestionImagesGalleryProps {
  images: QuestionImage[]
  questionLabel?: string
}

function QuestionImagesGallery({
  images,
  questionLabel,
}: QuestionImagesGalleryProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)

  const [shouldLoad, setShouldLoad] = useState(
    () => typeof IntersectionObserver === 'undefined',
  )
  const [preview, setPreview] = useState<ZoomPreview | null>(null)
  const [zoom, setZoom] = useState(1)

  useEffect(() => {
    if (shouldLoad) return

    const element = containerRef.current
    if (!element) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldLoad(true)
          observer.disconnect()
        }
      },
      { rootMargin: '300px 0px' },
    )

    observer.observe(element)

    return () => observer.disconnect()
  }, [shouldLoad])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (preview && !dialog.open) {
      dialog.showModal()
    } else if (!preview && dialog.open) {
      dialog.close()
    }
  }, [preview])

  function handleOpenZoom(nextPreview: ZoomPreview) {
    setZoom(1)
    setPreview(nextPreview)
  }

  function handleCloseZoom() {
    setPreview(null)
    setZoom(1)
  }

  return (
    <>
      <div
        ref={containerRef}
        className={`question-images ${
          images.length > 1
            ? 'question-images-multiple'
            : 'question-images-single'
        }`}
      >
        {images.map((image, index) => (
          <QuestionImageItem
            key={image.id}
            image={image}
            index={index}
            total={images.length}
            questionLabel={questionLabel}
            shouldLoad={shouldLoad}
            onZoom={handleOpenZoom}
          />
        ))}
      </div>

      <dialog
        ref={dialogRef}
        className="question-image-lightbox"
        aria-label={preview?.title ?? 'Xem hình minh họa phóng to'}
        onCancel={(event) => {
          event.preventDefault()
          handleCloseZoom()
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            handleCloseZoom()
          }
        }}
      >
        {preview && (
          <div className="question-image-lightbox-panel">
            <header className="question-image-lightbox-toolbar">
              <p className="question-image-lightbox-title">{preview.title}</p>

              <div className="question-image-lightbox-controls">
                <button
                  type="button"
                  aria-label="Thu nhỏ ảnh"
                  disabled={zoom <= ZOOM_MIN}
                  onClick={() =>
                    setZoom((current) =>
                      Math.max(ZOOM_MIN, current - ZOOM_STEP),
                    )
                  }
                >
                  −
                </button>

                <button
                  type="button"
                  aria-label="Đặt lại tỉ lệ 100%"
                  onClick={() => setZoom(1)}
                >
                  {Math.round(zoom * 100)}%
                </button>

                <button
                  type="button"
                  aria-label="Phóng to ảnh"
                  disabled={zoom >= ZOOM_MAX}
                  onClick={() =>
                    setZoom((current) =>
                      Math.min(ZOOM_MAX, current + ZOOM_STEP),
                    )
                  }
                >
                  +
                </button>

                <button
                  type="button"
                  className="question-image-lightbox-close"
                  onClick={handleCloseZoom}
                >
                  Đóng
                </button>
              </div>
            </header>

            <div className="question-image-lightbox-viewport">
              <img
                src={preview.url}
                alt={preview.alt}
                className={`question-image-lightbox-img ${
                  zoom === 1 ? 'fit' : ''
                }`}
                style={
                  zoom > 1
                    ? {
                        width: `${Math.round(zoom * 100)}%`,
                        height: 'auto',
                      }
                    : undefined
                }
              />
            </div>
          </div>
        )}
      </dialog>
    </>
  )
}

export interface QuestionImagesProps {
  images?: QuestionImage[]
  questionLabel?: string
}

export default function QuestionImages({
  images,
  questionLabel,
}: QuestionImagesProps) {
  if (!images || images.length === 0) {
    return null
  }

  const sortedImages = [...images].sort(
    (a, b) => a.position - b.position || a.id - b.id,
  )

  return (
    <QuestionImagesGallery
      images={sortedImages}
      questionLabel={questionLabel}
    />
  )
}
