import { z } from 'zod';
import type { AiConfiguredProvider, AiCopilotMode } from '@boardly/shared-types';
import { env } from '../../lib/env';
import { warnSwallowed } from '../../lib/errors';

export interface ResolvedAiConfig {
  configuredProvider: AiConfiguredProvider;
  effectiveProvider: 'gemini' | 'openai' | 'heuristic';
  effectiveMode: AiCopilotMode;
  model: string;
  apiKey?: string;
  timeoutMs: number;
}

export function resolveAiConfig(override?: {
  provider?: AiConfiguredProvider;
  apiKey?: string;
  model?: string;
  timeoutMs?: number;
}): ResolvedAiConfig {
  const configuredProvider = override?.provider ?? env.AI_PROVIDER;
  const apiKey = override?.apiKey ?? env.AI_API_KEY;
  const timeoutMs = override?.timeoutMs ?? env.AI_TIMEOUT_MS;
  const explicitModel = override?.model ?? env.AI_MODEL;

  if (configuredProvider === 'heuristic' || !apiKey) {
    return {
      configuredProvider,
      effectiveProvider: 'heuristic',
      effectiveMode: 'heuristic',
      model: 'boardly-heuristic-v1',
      timeoutMs,
    };
  }

  const effectiveProvider: 'gemini' | 'openai' =
    configuredProvider === 'auto'
      ? apiKey.startsWith('sk-')
        ? 'openai'
        : 'gemini'
      : configuredProvider;

  const model =
    explicitModel || (effectiveProvider === 'openai' ? 'gpt-4o-mini' : 'gemini-2.5-flash');

  return {
    configuredProvider,
    effectiveProvider,
    effectiveMode: 'llm',
    model,
    apiKey,
    timeoutMs,
  };
}

export interface StructuredCompletionResult<T> {
  data: T;
  mode: AiCopilotMode;
  model: string;
  fallbackReason?: string;
}

export async function generateWithLlmFallback<T>(params: {
  systemPrompt: string;
  userPrompt: string;
  schema: z.ZodType<T>;
  heuristicFallback: () => T;
  config?: ResolvedAiConfig;
  fetchImpl?: typeof fetch;
}): Promise<StructuredCompletionResult<T>> {
  const config = params.config ?? resolveAiConfig();
  if (config.effectiveProvider === 'heuristic' || !config.apiKey) {
    return {
      data: params.heuristicFallback(),
      mode: 'heuristic',
      model: 'boardly-heuristic-v1',
    };
  }

  const doFetch = params.fetchImpl ?? fetch;

  try {
    const rawJsonText =
      config.effectiveProvider === 'openai'
        ? await callOpenAi(doFetch, config, params.systemPrompt, params.userPrompt)
        : await callGemini(doFetch, config, params.systemPrompt, params.userPrompt);

    const parsedJson = JSON.parse(stripCodeFences(rawJsonText));
    const validated = params.schema.parse(parsedJson);
    return {
      data: validated,
      mode: 'llm',
      model: config.model,
    };
  } catch (err) {
    warnSwallowed(err, 'ai/provider.ts:generateWithLlmFallback');
    return {
      data: params.heuristicFallback(),
      mode: 'heuristic',
      model: 'boardly-heuristic-v1',
      fallbackReason: err instanceof Error ? err.message : 'LLM request failed',
    };
  }
}

function stripCodeFences(text: string): string {
  const trimmed = text.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
  }
  return trimmed;
}

async function callGemini(
  doFetch: typeof fetch,
  config: ResolvedAiConfig,
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    config.model
  )}:generateContent?key=${encodeURIComponent(config.apiKey!)}`;

  const res = await doFetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(config.timeoutMs),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`Gemini API HTTP ${res.status}`);
  }
  const payload = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Gemini returned empty completion');
  return text;
}

async function callOpenAi(
  doFetch: typeof fetch,
  config: ResolvedAiConfig,
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  const res = await doFetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey!}`,
    },
    signal: AbortSignal.timeout(config.timeoutMs),
    body: JSON.stringify({
      model: config.model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  if (!res.ok) {
    throw new Error(`OpenAI API HTTP ${res.status}`);
  }
  const payload = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = payload.choices?.[0]?.message?.content;
  if (!text) throw new Error('OpenAI returned empty completion');
  return text;
}
