import * as z from 'zod'
import { AppError } from '../../lib/errors.js'
import { buildSystemPrompt } from './ai.prompt.js'
import { salvageTruncatedJson } from './ai-json.js'

export type AiMessageContentPart =
  | { type: 'text'; text: string }
  | {
      type: 'image_url'
      image_url: {
        url: string
      }
    }

export type AiUserInput = string | AiMessageContentPart[]

export type CallAiOptions = {
  requireVision?: boolean
  // Yêu cầu model suy luận ít (câu trả lời ngắn và nhanh hơn). Chỉ áp dụng với
  // model hỗ trợ tham số này, hiện là openai/gpt-oss-* trên Groq.
  lightReasoning?: boolean
}

const envelope = z.object({
  choices: z
    .array(
      z.object({
        finish_reason: z.string(),
        message: z.object({ content: z.string().nullable() }),
      }),
    )
    .min(1),
})

const providerError = () =>
  new AppError('AI_PROVIDER_ERROR', 'Dịch vụ AI chưa trả được kết quả hợp lệ')

class InvalidOutput extends Error {}
class Unavailable extends Error {}

type ProviderName = 'Gemini' | 'Groq'

type Provider = {
  name: ProviderName
  url: string
  key?: string
  model?: string
  supportsVision: boolean
  maxImagesPerCall: number
  // Nhận tham số reasoning_effort (dùng khi gọi với lightReasoning)
  supportsReasoningEffort: boolean
  // Số token đầu ra tối đa gửi kèm request; không có thì dùng mặc định của nhà cung cấp
  maxCompletionTokens?: number
}

// openai/gpt-oss-* trên Groq (đo ngày 30/12/2026):
// - Không ghi rõ giới hạn thì Groq cắt câu trả lời ở 3.072 token, tính cả phần
//   suy luận. Với mức suy luận mặc định, 10 câu khó đã vượt mức này.
// - Gọi kèm lightReasoning thì phần suy luận còn vài chục token: 10 câu khó tốn
//   1.500–3.500 token, 20 câu khó khoảng 4.600 token.
// - Không đặt giới hạn quá cao: gói miễn phí chỉ cho 8.000 token mỗi phút và
//   Groq tính cả phần trả lời vào mức này. Đo thực tế: sau một câu trả lời gần
//   8.000 token, request kế tiếp bị từ chối ngay (HTTP 413).
// - Câu trả lời vượt giới hạn thì bị cắt ngang; callAiJsonWithMeta giữ lại các
//   câu đã viết xong (xem salvageTruncatedJson).
const GPT_OSS_MAX_COMPLETION_TOKENS = 5_120

const isGptOss = (model?: string): boolean =>
  Boolean(model && /gpt-oss/i.test(model))

function parseOptionalBoolean(value?: string): boolean | undefined {
  const normalized = value?.trim().toLowerCase()
  if (normalized === 'true' || normalized === '1') return true
  if (normalized === 'false' || normalized === '0') return false
  return undefined
}

function detectGeminiVision(model?: string): boolean {
  const override = parseOptionalBoolean(process.env.GEMINI_VISION_ENABLED)
  if (override !== undefined) return override

  const trimmed = model?.trim()
  if (!trimmed) return false

  return /^(?:models\/)?(?:gemini-(?:1\.5|2|2\.5|3)|gemma-3)/i.test(trimmed)
}

function detectGroqVision(model?: string): boolean {
  const override = parseOptionalBoolean(process.env.GROQ_VISION_ENABLED)
  if (override !== undefined) return override

  const trimmed = model?.trim()
  if (!trimmed) return false

  return /(?:vision|llama-4-(?:scout|maverick))/i.test(trimmed)
}

function getAllProviders(): Provider[] {
  return [
    {
      name: 'Gemini',
      url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
      key: process.env.AI_API_KEY,
      model: process.env.GEMINI_MODEL,
      supportsVision: detectGeminiVision(process.env.GEMINI_MODEL),
      maxImagesPerCall: 6,
      supportsReasoningEffort: false,
    },
    {
      name: 'Groq',
      url: 'https://api.groq.com/openai/v1/chat/completions',
      key: process.env.GROQ_API_KEY,
      model: process.env.GROQ_MODEL,
      supportsVision: detectGroqVision(process.env.GROQ_MODEL),
      maxImagesPerCall: 3,
      supportsReasoningEffort: isGptOss(process.env.GROQ_MODEL),
      maxCompletionTokens: isGptOss(process.env.GROQ_MODEL)
        ? GPT_OSS_MAX_COMPLETION_TOKENS
        : undefined,
    },
  ]
}

function getEligibleProviders(requireVision: boolean): Provider[] {
  return getAllProviders().filter((provider) => {
    const configured = Boolean(provider.key?.trim() && provider.model?.trim())
    if (!configured) return false
    return requireVision ? provider.supportsVision : true
  })
}

export function hasVisionProvider(): boolean {
  return getEligibleProviders(true).length > 0
}

export function getVisionMaxImagesPerCall(): number {
  const visionProviders = getEligibleProviders(true)
  if (visionProviders.length === 0) return 0
  // Lấy mức an toàn nhỏ nhất trong các provider Vision đang bật để fallback không vượt giới hạn
  return Math.min(
    ...visionProviders.map((provider) => provider.maxImagesPerCall),
  )
}

async function requestCompletion(
  provider: Provider,
  system: string,
  input: AiUserInput,
  signal: AbortSignal,
  lightReasoning: boolean,
) {
  if (!provider.key?.trim() || !provider.model?.trim()) {
    throw new Unavailable('MISSING_CONFIG')
  }

  let response: Response

  try {
    response = await fetch(provider.url, {
      method: 'POST',
      signal,
      headers: {
        Authorization: `Bearer ${provider.key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: provider.model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: input },
        ],
        response_format: { type: 'json_object' },
        ...(provider.maxCompletionTokens
          ? { max_completion_tokens: provider.maxCompletionTokens }
          : {}),
        ...(lightReasoning && provider.supportsReasoningEffort
          ? { reasoning_effort: 'low' }
          : {}),
      }),
    })
  } catch {
    throw new Unavailable()
  }

  if (!response.ok) {
    console.error(
      '[AI]',
      new URL(provider.url).hostname,
      'HTTP',
      response.status,
    )
  }

  if ([408, 429].includes(response.status) || response.status >= 500) {
    throw new Unavailable()
  }

  let body: unknown

  try {
    body = await response.json()
  } catch (error) {
    if (signal.aborted || error instanceof TypeError) throw new Unavailable()
    if (!response.ok) throw providerError()
    throw new InvalidOutput()
  }

  if (!response.ok) {
    const invalidJson = z.object({
      error: z.object({ code: z.literal('json_validate_failed') }),
    })
    if (invalidJson.safeParse(body).success) throw new InvalidOutput()

    // Ghi mã và đầu thông báo lỗi để biết vì sao bị từ chối (ví dụ 413 do quá giới hạn token)
    const detail = z
      .object({
        error: z.object({
          code: z.string().optional(),
          message: z.string().optional(),
        }),
      })
      .safeParse(body)
    if (detail.success) {
      console.error(
        '[AI]',
        provider.name,
        detail.data.error.code ?? '',
        (detail.data.error.message ?? '').slice(0, 160),
      )
    }
    throw providerError()
  }

  const parsed = envelope.safeParse(body)
  if (!parsed.success) throw new InvalidOutput()

  const first = parsed.data.choices[0]
  if (first.finish_reason === 'content_filter') throw providerError()

  // "length": model hết token đầu ra. Vẫn nhận để cứu các câu đã viết xong
  const truncated = first.finish_reason === 'length'
  if (
    (first.finish_reason !== 'stop' && !truncated) ||
    !first.message.content
  ) {
    throw new InvalidOutput(`finish_reason=${first.finish_reason}`)
  }

  return { content: first.message.content, truncated }
}

function parseCompletion(content: string, truncated: boolean): unknown {
  try {
    return JSON.parse(content)
  } catch {
    // Bị cắt ngang thì giữ các phần tử đã viết xong, bỏ phần viết dở
    const salvaged = truncated ? salvageTruncatedJson(content) : null
    if (!salvaged) {
      throw new InvalidOutput(truncated ? 'finish_reason=length' : 'JSON')
    }

    try {
      return JSON.parse(salvaged)
    } catch {
      throw new InvalidOutput('finish_reason=length')
    }
  }
}

export async function callAiJsonWithMeta<T>(
  task: string,
  input: AiUserInput,
  schema: z.ZodType<T>,
  options: CallAiOptions = {},
): Promise<{ data: T; model: string }> {
  const requireVision = options.requireVision ?? false
  const providers = getEligibleProviders(requireVision)

  if (providers.length === 0) {
    console.error(
      '[AI]',
      requireVision ? 'NO_VISION_PROVIDER' : 'NO_CONFIGURED_PROVIDER',
    )
    throw providerError()
  }

  const deadline = AbortSignal.timeout(60_000)

  for (let index = 0; index < providers.length && !deadline.aborted; index++) {
    const provider = providers[index]
    const hasFallback = index < providers.length - 1
    const providerSignal = hasFallback
      ? AbortSignal.any([deadline, AbortSignal.timeout(40_000)])
      : deadline

    let retry = false

    while (!deadline.aborted) {
      try {
        const { content, truncated } = await requestCompletion(
          provider,
          buildSystemPrompt(task, retry),
          input,
          providerSignal,
          options.lightReasoning ?? false,
        )

        const json = parseCompletion(content, truncated)

        const result = schema.safeParse(json)
        if (!result.success) {
          throw new InvalidOutput(truncated ? 'finish_reason=length' : 'SCHEMA')
        }

        if (truncated) {
          console.warn(
            '[AI]',
            provider.name,
            'TRUNCATED: giữ phần đã viết xong',
          )
        }

        return {
          data: result.data,
          model: (provider.model ?? 'unknown').trim().slice(0, 100),
        }
      } catch (error) {
        if (providerSignal.aborted) {
          console.error('[AI]', provider.name, 'TIMEOUT')
        } else if (error instanceof InvalidOutput) {
          console.error(
            '[AI]',
            provider.name,
            'INVALID_OUTPUT',
            retry ? 2 : 1,
            error.message,
          )
        } else if (error instanceof Unavailable) {
          console.error('[AI]', provider.name, error.message || 'UNAVAILABLE')
        } else {
          console.error('[AI]', provider.name, 'REQUEST_FAILED')
        }

        if (deadline.aborted) throw providerError()

        if (error instanceof InvalidOutput && !retry) {
          retry = true
          continue
        }

        if (error instanceof Unavailable && hasFallback) {
          break
        }

        throw providerError()
      }
    }
  }

  throw providerError()
}

export async function callAiJson<T>(
  task: string,
  input: AiUserInput,
  schema: z.ZodType<T>,
  options: CallAiOptions = {},
): Promise<T> {
  const { data } = await callAiJsonWithMeta(task, input, schema, options)
  return data
}
