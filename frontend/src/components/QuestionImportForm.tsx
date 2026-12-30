import { useConfirmation } from '../hooks/useConfirmation'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { ApiError } from '../api/client'
import { questionsApi } from '../api/questions'
import type { QuestionInput } from '../api/types'
import { questionSetsApi } from '../api/questionSets'
import DraftSourceDialog from './DraftSourceDialog'
import PdfPageCompareDialog from './PdfPageCompareDialog'
import PdfTextInput from './PdfTextInput'
import QuestionDraftReview from './QuestionDraftReview'
import { createPdfPreviewSource } from '../lib/pdf/pdf.preview'
import type { PdfPreviewSource } from '../lib/pdf/pdf.preview'
import type {
  PdfOcrErrorPage,
  PdfPageResult,
  PdfSourceLine,
  PdfTextResult,
} from '../lib/pdf/pdf.types'
import type { QuestionDraft } from '../lib/questionDraft'
import {
  applySuggestedDraftImages,
  confirmAllSuggestedImages,
  confirmDraftSuggestedImages,
  countDraftImages,
  countSuggestedImages,
  createQuestionDrafts,
  dismissAllSuggestedImages,
  dismissDraftSuggestedImages,
  getDraftErrors,
  countCorrectAnswers,
  getTotalImageBytes,
  MAX_IMAGES_PER_QUESTION,
  MAX_TOTAL_IMAGE_BYTES,
  removeQuestionDraft,
  toImportQuestion,
  updateDraftImages,
  updateDraftQuestion,
} from '../lib/questionDraft'
import AiSolveDraftPanel from './AiSolveDraftPanel'
import { draftSignature } from '../lib/draftSignature'
import { scanDraftImagesFromPdf } from '../lib/pdf/pdf.detect'
import type { ScanDraftImagesProgress } from '../lib/pdf/pdf.detect'

function formatMegabytes(bytes: number): string {
  return (bytes / 1024 / 1024).toLocaleString('vi-VN', {
    maximumFractionDigits: 1,
  })
}

function withImageWarning(message: string, imageCount: number): string {
  return imageCount > 0
    ? `${message}\n${imageCount} ảnh đã cắt cũng sẽ bị xóa.`
    : message
}

interface QuestionImportFormProps {
  subjectId: number
  onSuccess: () => void
  onCancel: () => void
}

export default function QuestionImportForm({
  subjectId,
  onSuccess,
  onCancel,
}: QuestionImportFormProps) {
  const { ask, confirmation } = useConfirmation()
  const [text, setText] = useState('')
  const [importMode, setImportMode] = useState<'pdf' | 'text'>('pdf')
  const [parsedMode, setParsedMode] = useState<'pdf' | 'text' | null>(null)
  const [parsedText, setParsedText] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<QuestionDraft[]>([])
  const [parsing, setParsing] = useState(false)
  const [foundNothing, setFoundNothing] = useState(false)
  const [error, setError] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [title, setTitle] = useState('')
  const [readingPdf, setReadingPdf] = useState(false)
  const [sourceLines, setSourceLines] = useState<PdfSourceLine[]>([])

  // File PDF của bản nháp hiện tại, giữ trong phiên nhập để mở lại trang gốc.
  const [pdfSource, setPdfSource] = useState<PdfPreviewSource | null>(null)
  const [sourceDraftId, setSourceDraftId] = useState<string | null>(null)
  const [pdfPages, setPdfPages] = useState<PdfPageResult[]>([])
  const [lowConfidencePages, setLowConfidencePages] = useState<number[]>([])
  const [ocrErrorPages, setOcrErrorPages] = useState<PdfOcrErrorPage[]>([])
  const [comparePage, setComparePage] = useState<number | null>(null)
  const [scanningImages, setScanningImages] = useState(false)
  const [scanProgress, setScanProgress] =
    useState<ScanDraftImagesProgress | null>(null)
  const scanAbortRef = useRef<AbortController | null>(null)

  const [skippedLines, setSkippedLines] = useState<
    { line: number; text: string }[]
  >([])

  const savingRef = useRef(false)

  const navigate = useNavigate()

  const imageCount = countDraftImages(drafts)

  // Đổi file hoặc rời form thì đóng tài liệu PDF cũ để giải phóng bộ nhớ.
  useEffect(() => {
    return () => {
      void pdfSource?.destroy()
    }
  }, [pdfSource])

  // Hủy lượt quét ảnh đang chạy khi rời khỏi form nhập.
  useEffect(() => {
    return () => {
      scanAbortRef.current?.abort()
      scanAbortRef.current = null
    }
  }, [])

  // Ảnh đã cắt chỉ nằm trong trình duyệt, tải lại trang là mất.
  useEffect(() => {
    if (imageCount === 0) return

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
    }

    window.addEventListener('beforeunload', handleBeforeUnload)

    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [imageCount])

  function stopImageScan() {
    scanAbortRef.current?.abort()
    scanAbortRef.current = null
    setScanningImages(false)
  }

  function startAutoDetectImages(
    source: PdfPreviewSource,
    targetDrafts: QuestionDraft[],
    lines: PdfSourceLine[],
  ) {
    scanAbortRef.current?.abort()

    const controller = new AbortController()
    scanAbortRef.current = controller

    setScanningImages(true)
    setScanProgress(null)

    void scanDraftImagesFromPdf({
      source,
      items: targetDrafts.map((draft) => ({
        id: draft.id,
        sourceLines: draft.sourceLines,
        existingImageCount: draft.images.length,
      })),
      documentLines: lines,
      signal: controller.signal,
      maxImagesPerQuestion: MAX_IMAGES_PER_QUESTION,
      maxTotalBytes: MAX_TOTAL_IMAGE_BYTES,
      onProgress: (progress) => {
        if (!controller.signal.aborted) {
          setScanProgress(progress)
        }
      },
      onPageDetected: (pageSuggestedById) => {
        if (!controller.signal.aborted && pageSuggestedById.size > 0) {
          setDrafts((current) =>
            applySuggestedDraftImages(current, pageSuggestedById),
          )
        }
      },
    })
      .catch(() => {
        // Nếu người dùng dừng quét hoặc có trang lỗi, giữ nguyên bản nháp văn bản
      })
      .finally(() => {
        if (scanAbortRef.current === controller) {
          scanAbortRef.current = null
          setScanningImages(false)
        }
      })
  }

  async function parseSource(
    input: string,
    pdf?: {
      result: PdfTextResult
      file: File
      signal: AbortSignal
    },
  ): Promise<boolean> {
    if (parsing || savingRef.current || editingId !== null) {
      return false
    }

    if (!input.trim()) {
      setError('Vui lòng nhập nội dung câu hỏi.')
      return false
    }

    if (input.length > 50000) {
      setError('Văn bản không được vượt quá 50.000 ký tự.')
      return false
    }

    if (
      !pdf &&
      parsedMode === 'text' &&
      input === parsedText &&
      drafts.length > 0
    ) {
      return true
    }

    if (
      drafts.length > 0 &&
      !(await ask({
        title: 'Thay bản nháp hiện tại?',
        description: withImageWarning(
          'Khi phân tích thành công, nội dung mới sẽ thay thế bản nháp hiện tại.',
          imageCount,
        ),
        confirmLabel: 'Phân tích lại',
        tone: 'danger',
      }))
    ) {
      return false
    }

    setParsing(true)
    setError('')
    setSaveError('')

    try {
      pdf?.signal.throwIfAborted()

      const response = await questionsApi.parse(input)

      pdf?.signal.throwIfAborted()

      const result = response.data

      if (result.questions.length === 0) {
        setError(
          'Không tìm thấy câu hỏi. Vui lòng kiểm tra định dạng hoặc chỉnh bố cục trong phần nâng cao.',
        )

        if (drafts.length === 0 && (!pdf || !text.trim())) {
          setFoundNothing(true)
          setSkippedLines(result.skippedLines ?? [])
          setSourceLines(pdf?.result.sourceLines ?? [])
          setPdfPages(pdf?.result.pages ?? [])
          setLowConfidencePages(pdf?.result.lowConfidencePages ?? [])
          setOcrErrorPages(pdf?.result.ocrErrorPages ?? [])
          setComparePage(null)

          if (pdf) {
            stopImageScan()
            setPdfSource(createPdfPreviewSource(pdf.file))
          } else {
            setText(input)
          }
        }

        return false
      }

      const lines = pdf?.result.sourceLines ?? []
      const pages = pdf?.result.pages ?? []

      const nextDrafts = createQuestionDrafts(result, lines, pages)

      if (!pdf) setText(input)
      setParsedText(input)
      setParsedMode(pdf ? 'pdf' : 'text')
      setDrafts(nextDrafts)
      setSkippedLines(result.skippedLines ?? [])
      setSourceLines(lines)
      setPdfPages(pages)
      setLowConfidencePages(pdf?.result.lowConfidencePages ?? [])
      setOcrErrorPages(pdf?.result.ocrErrorPages ?? [])
      setComparePage(null)
      setFoundNothing(false)
      setEditingId(null)
      setSourceDraftId(null)
      const nextPdfSource = pdf ? createPdfPreviewSource(pdf.file) : null

      stopImageScan()
      setScanProgress(null)
      setPdfSource(nextPdfSource)

      if (pdf && nextPdfSource) {
        setTitle(
          pdf.file.name
            .replace(/\.pdf$/i, '')
            .trim()
            .slice(0, 200),
        )
        startAutoDetectImages(nextPdfSource, nextDrafts, lines)
      }

      return true
    } catch (err) {
      if (pdf?.signal.aborted) {
        return false
      }

      setError(
        err instanceof Error ? err.message : 'Không thể phân tích văn bản.',
      )

      return false
    } finally {
      setParsing(false)
    }
  }

  async function handlePdfExtract(
    result: PdfTextResult,
    file: File,
    signal: AbortSignal,
  ): Promise<boolean> {
    return parseSource(result.text, {
      result,
      file,
      signal,
    })
  }

  async function handleParse() {
    if (readingPdf) return

    await parseSource(text)
  }

  function handleSaveDraft(id: string, updated: QuestionInput) {
    setDrafts((current) => updateDraftQuestion(current, id, updated))

    setEditingId(null)
    setSaveError('')
  }

  function handleApplyAiSuggestion(
    id: string,
    signature: string,
    optionIndex: number,
    explanation: string,
  ) {
    setDrafts((current) =>
      current.map((draft) => {
        if (
          draft.id !== id ||
          draftSignature(draft) !== signature ||
          countCorrectAnswers(draft.question) !== 0 ||
          draft.suggestedImages.length > 0 ||
          optionIndex < 0 ||
          optionIndex >= draft.question.options.length
        ) {
          return draft
        }

        return {
          ...draft,
          question: {
            ...draft.question,
            explanation: explanation.trim(),
            options: draft.question.options.map((option, index) => ({
              ...option,
              isCorrect: index === optionIndex,
            })),
          },
        }
      }),
    )

    setSaveError('')
  }

  function handleDeleteDraft(id: string) {
    setDrafts((current) => removeQuestionDraft(current, id))

    setEditingId(null)
    setSaveError('')
  }

  // Ảnh gắn theo id của bản nháp nên sửa hoặc xóa câu khác không làm lệch ảnh.
  function handleChangeImages(id: string, images: string[]) {
    setDrafts((current) => updateDraftImages(current, id, images))

    setSaveError('')
  }

  function handleConfirmSuggestedImages(id: string) {
    setDrafts((current) => confirmDraftSuggestedImages(current, id))
    setSaveError('')
  }

  function handleDismissSuggestedImages(id: string) {
    setDrafts((current) => dismissDraftSuggestedImages(current, id))
    setSaveError('')
  }

  function handleConfirmAllSuggestedImages() {
    setDrafts((current) => confirmAllSuggestedImages(current))
    setSaveError('')
  }

  function handleDismissAllSuggestedImages() {
    setDrafts((current) => dismissAllSuggestedImages(current))
    setSaveError('')
  }

  const suggestedImageCount = countSuggestedImages(drafts)
  const suggestedQuestionCount = drafts.filter(
    (draft) => draft.suggestedImages.length > 0,
  ).length

  const sourceChanged =
    parsedText !== null &&
    (importMode !== parsedMode ||
      (importMode === 'text' && text !== parsedText))

  const hasImages = imageCount > 0
  const totalImageBytes = getTotalImageBytes(drafts)
  const imagesTooLarge = totalImageBytes > MAX_TOTAL_IMAGE_BYTES
  const busy = readingPdf || parsing || saving

  const canSave =
    !foundNothing &&
    !sourceChanged &&
    !imagesTooLarge &&
    drafts.length >= 1 &&
    drafts.length <= 100 &&
    drafts.every((draft) => getDraftErrors(draft).length === 0)

  const sourceDraftIndex = drafts.findIndex(
    (draft) => draft.id === sourceDraftId,
  )

  const sourceDraft = sourceDraftIndex >= 0 ? drafts[sourceDraftIndex] : null

  function formatImportError(err: unknown, fallback: string): string {
    if (err instanceof ApiError && err.details.length > 0) {
      const firstDetail = err.details[0]
      const match = /^questions\[(\d+)\]/.exec(firstDetail.field)
      const prefix = match ? `Câu ${Number(match[1]) + 1}: ` : ''

      return `${prefix}${firstDetail.message}`
    }

    return err instanceof Error ? err.message : fallback
  }

  async function handleBulkSave() {
    if (!canSave || busy || savingRef.current || editingId !== null) {
      return
    }

    if (hasImages) {
      setSaveError(
        'Lưu riêng vào ngân hàng chưa hỗ trợ hình minh họa. Vui lòng nhập tên đề và chọn "Lưu và tạo đề" để giữ ảnh.',
      )
      return
    }

    savingRef.current = true
    setSaving(true)
    setSaveError('')

    try {
      const questions = drafts.map((draft) => draft.question)

      await questionsApi.bulkCreate(subjectId, questions)

      onSuccess()
    } catch (err) {
      setSaveError(
        formatImportError(err, 'Không thể lưu các câu hỏi. Vui lòng thử lại.'),
      )
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  async function handleCreateQuestionSet() {
    if (!canSave || busy || savingRef.current || editingId !== null) {
      return
    }

    const normalizedTitle = title.trim()

    if (!normalizedTitle) {
      setSaveError('Vui lòng nhập tên đề kiểm tra.')
      return
    }

    if (normalizedTitle.length > 200) {
      setSaveError('Tên đề không được vượt quá 200 ký tự.')
      return
    }

    savingRef.current = true
    setSaving(true)
    setSaveError('')

    try {
      const response = await questionSetsApi.importQuestions(subjectId, {
        title: normalizedTitle,
        questions: drafts.map(toImportQuestion),
      })

      const createdSet = response.data

      navigate(`/exams/start?subjectId=${subjectId}&setId=${createdSet.id}`, {
        replace: true,
      })
    } catch (err) {
      setSaveError(formatImportError(err, 'Không thể tạo đề kiểm tra.'))
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  return (
    <section className="ui-card question-import-form">
      {confirmation}
      <h2>Nhập nhiều câu hỏi</h2>

      <div
        className="question-import-mode-tabs"
        role="group"
        aria-label="Phương thức nhập câu hỏi"
      >
        <button
          type="button"
          aria-pressed={importMode === 'pdf'}
          className={importMode === 'pdf' ? 'active' : ''}
          disabled={busy || editingId !== null}
          onClick={() => setImportMode('pdf')}
        >
          Tải PDF
        </button>

        <button
          type="button"
          aria-pressed={importMode === 'text'}
          className={importMode === 'text' ? 'active' : ''}
          disabled={busy || editingId !== null}
          onClick={() => setImportMode('text')}
        >
          Nhập văn bản
        </button>
      </div>

      {importMode === 'pdf' ? (
        <div className="question-import-pdf-panel">
          <PdfTextInput
            onExtract={handlePdfExtract}
            maxCharacters={50000}
            disabled={parsing || saving || editingId !== null}
            onReadingChange={setReadingPdf}
          />
        </div>
      ) : (
        <>
          <p>Dán nội dung câu hỏi trắc nghiệm để hệ thống tự động phân tích.</p>

          <details className="question-import-guide">
            <summary>Xem định dạng văn bản được hỗ trợ</summary>

            <pre>{`Câu 1: TCP là giao thức thuộc loại nào?
A. Không kết nối
B. Hướng kết nối
C. Quảng bá
D. Mã hóa
Đáp án: B`}</pre>
          </details>

          <label htmlFor="question-import-text">Nội dung văn bản *</label>

          <textarea
            id="question-import-text"
            className="ui-input"
            aria-describedby={error ? 'import-error' : undefined}
            aria-invalid={!!error}
            value={text}
            disabled={busy || editingId !== null}
            onChange={(event) => {
              setText(event.target.value)
              setError('')
              setSaveError('')
            }}
            placeholder="Dán các câu hỏi của bạn vào đây..."
            rows={10}
            maxLength={50000}
          />

          <p className="question-import-counter">
            {text.length.toLocaleString('vi-VN')} / 50.000 ký tự
          </p>
        </>
      )}

      {sourceChanged && drafts.length > 0 && (
        <p className="status-error" role="status">
          Bạn đang xem nguồn nhập khác với bản nháp đã tạo. Hãy quay lại chế độ
          trước hoặc phân tích lại nội dung mới.
        </p>
      )}

      {error && (
        <p id="import-error" className="status-error" role="alert">
          {error}
        </p>
      )}

      <div className="library-actions">
        <button
          type="button"
          className="ui-button ui-button-ghost"
          disabled={busy}
          onClick={async () => {
            if (
              (drafts.length > 0 || text.trim()) &&
              !(await ask({
                title: 'Bỏ nội dung đang nhập?',
                description: withImageWarning(
                  'Văn bản và câu hỏi chưa lưu sẽ bị xóa.',
                  imageCount,
                ),
                confirmLabel: 'Bỏ nội dung',
                tone: 'danger',
              }))
            )
              return
            onCancel()
          }}
        >
          Hủy
        </button>

        {importMode === 'text' && (
          <button
            type="button"
            className="ui-button ui-button-primary"
            disabled={
              busy ||
              editingId !== null ||
              !text.trim() ||
              (parsedMode === 'text' &&
                text === parsedText &&
                drafts.length > 0)
            }
            onClick={() => void handleParse()}
          >
            {parsing ? 'Đang phân tích...' : 'Phân tích câu hỏi'}
          </button>
        )}
      </div>

      {!sourceChanged &&
        (lowConfidencePages.length > 0 || ocrErrorPages.length > 0) && (
          <div className="question-import-warnings" role="status">
            <h3>Cần đối chiếu kết quả nhận dạng chữ (OCR)</h3>

            {lowConfidencePages.length > 0 && (
              <p>
                Trang độ tin cậy thấp:{' '}
                {lowConfidencePages.map((pageNum) => {
                  const meta = pdfPages.find((item) => item.page === pageNum)
                  return (
                    <button
                      key={`low-${pageNum}`}
                      type="button"
                      disabled={!pdfSource}
                      style={{ marginRight: 8, marginTop: 4 }}
                      onClick={() => setComparePage(pageNum)}
                    >
                      Đối chiếu trang {pageNum}
                      {typeof meta?.ocrConfidence === 'number'
                        ? ` (${meta.ocrConfidence}%)`
                        : ''}
                    </button>
                  )
                })}
              </p>
            )}

            {ocrErrorPages.length > 0 && (
              <ul>
                {ocrErrorPages.map((item) => (
                  <li key={`err-${item.page}`}>
                    <strong>Trang {item.page}:</strong> {item.message}{' '}
                    {pdfSource && (
                      <button
                        type="button"
                        onClick={() => setComparePage(item.page)}
                      >
                        Xem trang gốc
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

      {pdfSource && comparePage !== null && (
        <PdfPageCompareDialog
          key={comparePage}
          source={pdfSource}
          initialPage={comparePage}
          pages={pdfPages}
          onClose={() => setComparePage(null)}
        />
      )}

      {!sourceChanged && skippedLines.length > 0 && (
        <div className="question-import-warnings" role="alert">
          <h3>Có {skippedLines.length} dòng chưa được nhận dạng</h3>

          <p>Vui lòng kiểm tra để tránh bỏ sót nội dung câu hỏi.</p>

          <details>
            <summary>Xem các dòng bị bỏ qua</summary>

            <ul>
              {skippedLines.map((item, index) => {
                const source = sourceLines[item.line - 1]

                return (
                  <li key={`${item.line}-${index}`}>
                    <strong>
                      Dòng {item.line}
                      {source &&
                        ` · Trang ${source.page} · Cột ${source.column}`}
                      {': '}
                    </strong>

                    {item.text}
                  </li>
                )
              })}
            </ul>
          </details>
        </div>
      )}

      {drafts.length > 0 && (
        <div className="question-import-preview">
          {scanningImages && (
            <div className="draft-scan-banner" role="status" aria-live="polite">
              <p>
                Đang tự phát hiện hình minh họa từ PDF
                {scanProgress
                  ? `: trang ${scanProgress.currentPage}/${scanProgress.totalPages} (tìm thấy ${scanProgress.detectedImages} ảnh)`
                  : '...'}
              </p>

              <button type="button" onClick={stopImageScan}>
                Dừng quét
              </button>
            </div>
          )}

          {!scanningImages && suggestedImageCount > 0 && (
            <div className="draft-suggested-summary" role="status">
              <p>
                Hệ thống đã tự phát hiện{' '}
                <strong>{suggestedImageCount} hình minh họa</strong> cho{' '}
                <strong>{suggestedQuestionCount} câu hỏi</strong>. Hãy kiểm tra
                nhanh bên dưới rồi xác nhận hoặc cắt lại.
              </p>

              <div className="draft-suggested-summary-actions">
                <button
                  type="button"
                  className="draft-suggested-confirm"
                  disabled={busy || editingId !== null}
                  onClick={handleConfirmAllSuggestedImages}
                >
                  Xác nhận tất cả ({suggestedImageCount} ảnh)
                </button>

                <button
                  type="button"
                  disabled={busy || editingId !== null}
                  onClick={handleDismissAllSuggestedImages}
                >
                  Bỏ tất cả đề xuất
                </button>
              </div>
            </div>
          )}

          <QuestionDraftReview
            key={`review-${drafts[0].id}`}
            subjectId={subjectId}
            drafts={drafts}
            editingId={editingId}
            disabled={busy}
            onEdit={setEditingId}
            onUpdate={handleSaveDraft}
            onDelete={handleDeleteDraft}
            onOpenSource={pdfSource ? setSourceDraftId : undefined}
            onConfirmSuggestedImages={handleConfirmSuggestedImages}
            onDismissSuggestedImages={handleDismissSuggestedImages}
          />

          <AiSolveDraftPanel
            key={`ai-${drafts[0].id}`}
            drafts={drafts}
            disabled={
              busy ||
              sourceChanged ||
              editingId !== null ||
              sourceDraftId !== null
            }
            onApply={handleApplyAiSuggestion}
          />

          {pdfSource && sourceDraft && (
            <DraftSourceDialog
              key={`source-${sourceDraft.id}`}
              source={pdfSource}
              draft={sourceDraft}
              number={sourceDraftIndex + 1}
              documentLines={sourceLines}
              onChangeImages={(images) =>
                handleChangeImages(sourceDraft.id, images)
              }
              onClose={() => setSourceDraftId(null)}
            />
          )}

          {imagesTooLarge && (
            <p className="status-error" role="alert">
              Tổng dung lượng ảnh là {formatMegabytes(totalImageBytes)} MB, vượt
              quá {formatMegabytes(MAX_TOTAL_IMAGE_BYTES)} MB. Hãy xóa bớt ảnh
              hoặc chọn vùng nhỏ hơn.
            </p>
          )}

          {sourceChanged && (
            <p className="status-error" role="alert">
              Văn bản gốc đã thay đổi. Vui lòng phân tích lại trước khi lưu.
            </p>
          )}

          {editingId !== null && (
            <p role="status">
              Hãy hoàn thành hoặc hủy chỉnh sửa câu hỏi trước khi lưu đề.
            </p>
          )}

          {saveError && (
            <p className="status-error" role="alert">
              {saveError}
            </p>
          )}

          <div className="question-import-create-set">
            <div className="import-title-row">
              <label htmlFor="import-set-title">Tên đề kiểm tra</label>
              <small id="import-title-count">{title.length} / 200 ký tự</small>
            </div>

            <input
              id="import-set-title"
              aria-describedby="import-title-count"
              type="text"
              value={title}
              maxLength={200}
              disabled={busy}
              placeholder="Ví dụ: Đề thi thử Mạng máy tính số 1"
              onChange={(event) => {
                setTitle(event.target.value)
                setSaveError('')
              }}
            />

            {hasImages && (
              <p className="question-import-image-notice" role="status">
                Bản nháp đang có <strong>{imageCount} hình minh họa</strong>.
                Lưu riêng vào ngân hàng hiện chưa hỗ trợ ảnh nên nút{' '}
                <strong>Chỉ lưu vào ngân hàng</strong> đã được khóa — vui lòng
                nhập tên đề và chọn <strong>Lưu và tạo đề</strong> để giữ ảnh.
              </p>
            )}

            {suggestedImageCount > 0 && (
              <p className="draft-warnings" role="status">
                Còn {suggestedImageCount} ảnh đề xuất chưa được xác nhận. Các
                ảnh chưa xác nhận sẽ không được lưu vào đề — hãy bấm{' '}
                <strong>Xác nhận</strong> ở trên nếu muốn giữ lại.
              </p>
            )}

            <div className="question-import-save-actions">
              <button
                type="button"
                disabled={!canSave || busy || editingId !== null || hasImages}
                title={
                  hasImages
                    ? 'Lưu riêng vào ngân hàng chưa hỗ trợ ảnh. Hãy chọn Lưu và tạo đề.'
                    : undefined
                }
                onClick={() => void handleBulkSave()}
              >
                Chỉ lưu vào ngân hàng
              </button>

              <button
                type="button"
                disabled={
                  !canSave || busy || editingId !== null || !title.trim()
                }
                onClick={() => void handleCreateQuestionSet()}
              >
                {saving
                  ? 'Đang lưu...'
                  : `Lưu và tạo đề (${drafts.length} câu)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
