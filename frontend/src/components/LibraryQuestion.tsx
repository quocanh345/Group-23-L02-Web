import { CircleCheck, Lightbulb, Image as ImageIcon } from 'lucide-react'
import type { Question, SharedQuestionPreview } from '../api/types'
import QuestionImages from './QuestionImages'
import './LibraryQuestion.css'

type Props = { number: number } & (
  | { question: Question; preview?: never }
  | { preview: SharedQuestionPreview; question?: never }
)
const levels = { easy: 'Dễ', medium: 'Trung bình', hard: 'Khó' }

export default function LibraryQuestion({ question, preview, number }: Props) {
  const item = question ?? preview
  const images = preview ? preview.imageCount : (question?.images?.length ?? 0)
  const options = [...item.options].sort((a, b) => a.position - b.position)
  const Heading = preview ? 'h3' : 'h2'
  return (
    <>
      <div className="library-meta">
        <strong>Câu {number}</strong>
        <span
          className={`library-tag ${item.difficulty === 'easy' ? 'green' : item.difficulty === 'medium' ? 'amber' : ''}`}
        >
          {levels[item.difficulty]}
        </span>
        {question && (
          <span
            className={
              question.source === 'ai'
                ? 'library-tag cyan'
                : 'library-tag muted'
            }
          >
            {question.source === 'ai' ? 'AI' : 'Thủ công'}
          </span>
        )}
        {item.topic && <span>{item.topic}</span>}
        {images > 0 && (
          <span className="library-tag muted">
            <ImageIcon size={14} aria-hidden="true" />
            {images} ảnh
          </span>
        )}
      </div>
      <Heading>{item.content}</Heading>
      {question && (
        <QuestionImages
          images={question.images}
          questionLabel={`câu ${number}`}
        />
      )}
      <ol className="library-options">
        {options.map((option, index) => {
          const correct = question && 'isCorrect' in option && option.isCorrect
          return (
            <li
              key={option.position}
              className={correct ? 'is-correct' : undefined}
            >
              <b>{String.fromCharCode(65 + index)}</b>
              <span>{option.content}</span>
              {correct && (
                <strong>
                  <CircleCheck size={17} aria-hidden="true" />
                  Đúng
                </strong>
              )}
            </li>
          )
        })}
      </ol>
      {question?.explanation && (
        <div className="library-explanation">
          <Lightbulb size={18} aria-hidden="true" />
          <p>
            <strong>Giải thích</strong> {question.explanation}
          </p>
        </div>
      )}
    </>
  )
}
