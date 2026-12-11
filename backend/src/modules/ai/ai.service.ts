import * as z from 'zod'
import { AppError } from '../../lib/errors.js'
import { buildSystemPrompt } from './ai.prompt.js'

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

type Provider = {
  url: string
  key?: string
  model?: string
}

async function requestText(
  provider: Provider,
  system: string,
  input: string,
  signal: AbortSignal,
) {
  if (!provider.key || !provider.model) throw providerError()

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

export async function callAiJson<T>(
  task: string,
  input: string,
  schema: z.ZodType<T>,
): Promise<T> {
  const gemini: Provider = {
    url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    key: process.env.AI_API_KEY,
    model: process.env.GEMINI_MODEL,
  }

  const groq: Provider = {
    url: 'https://api.groq.com/openai/v1/chat/completions',
    key: process.env.GROQ_API_KEY,
    model: process.env.GROQ_MODEL,
  }

  const deadline = AbortSignal.timeout(60_000)
  let provider = gemini
  let retry = false

  while (!deadline.aborted) {
    const signal = AbortSignal.any([deadline, AbortSignal.timeout(20_000)])

    try {
      const raw = await requestText(
        provider,
        buildSystemPrompt(task, retry),
        input,
        signal,
      )

      let json: unknown
      try {
        json = JSON.parse(raw)
      } catch {
        throw new InvalidOutput()
      }

      const result = schema.safeParse(json)
      if (!result.success) throw new InvalidOutput()

      return result.data
    } catch (error) {
      if (error instanceof InvalidOutput && !retry) {
        retry = true
        continue
      }

      if (
        error instanceof Unavailable &&
        provider == gemini &&
        groq.key &&
        groq.model
      ) {
        provider = groq
        continue
      }

      throw providerError()
    }
  }
  throw providerError()
}
