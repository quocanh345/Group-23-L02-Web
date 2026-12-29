import * as z from 'zod'
import { AppError } from '../../lib/errors.js'
import { buildSystemPrompt } from './ai.prompt.js'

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
}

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
    },
    {
      name: 'Groq',
      url: 'https://api.groq.com/openai/v1/chat/completions',
      key: process.env.GROQ_API_KEY,
      model: process.env.GROQ_MODEL,
      supportsVision: detectGroqVision(process.env.GROQ_MODEL),
      maxImagesPerCall: 3,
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
    throw providerError()
  }

  const parsed = envelope.safeParse(body)
  if (!parsed.success) throw new InvalidOutput()

  const first = parsed.data.choices[0]
  if (first.finish_reason === 'content_filter') throw providerError()
  if (first.finish_reason !== 'stop' || !first.message.content) {
    throw new InvalidOutput()
  }

  return first.message.content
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
        const raw = await requestCompletion(
          provider,
          buildSystemPrompt(task, retry),
          input,
          providerSignal,
        )

        let json: unknown
        try {
          json = JSON.parse(raw)
        } catch {
          throw new InvalidOutput()
        }

        const result = schema.safeParse(json)
        if (!result.success) throw new InvalidOutput()

        return {
          data: result.data,
          model: (provider.model ?? 'unknown').trim().slice(0, 100),
        }
      } catch (error) {
        if (providerSignal.aborted) {
          console.error('[AI]', provider.name, 'TIMEOUT')
        } else if (error instanceof InvalidOutput) {
          console.error('[AI]', provider.name, 'INVALID_OUTPUT', retry ? 2 : 1)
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
