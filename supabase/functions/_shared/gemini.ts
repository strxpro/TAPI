/** One question to Gemini with an answer in a fixed shape. The key never leaves the server. */
import { isRecord } from './db.ts';
import { secret } from './secret.ts';

export interface Question {
  /** Our orders. Kept apart from everything other people wrote. */
  rules: string;
  /** Data only: a photo, or JSON with texts of venue owners. */
  parts: ({ text: string } | { inlineData: { mimeType: string; data: string } })[];
  /** Subset of OpenAPI understood by the service. The caller checks the answer again anyway. */
  schema: Record<string, unknown>;
  temperature: number;
  maxOutputTokens: number;
  timeoutMs: number;
}

/**
 *  off        no key or no model set: nothing was sent
 *  refused    the service said no before doing any work (not billed)
 *  blocked    its safety filter stopped the answer
 *  timeout    no answer in time, it may still be billed
 *  garbled    an answer that is not whole JSON
 */
export type Answer = { ok: true; value: unknown } | {
  ok: false;
  why: 'off' | 'refused' | 'blocked' | 'timeout' | 'garbled';
};

export async function ask(question: Question): Promise<Answer> {
  const [key, model] = await Promise.all([secret('GEMINI_API_KEY'), secret('GEMINI_MODEL')]);
  if (!key || !model || !/^[a-z0-9.-]+$/.test(model)) return { ok: false, why: 'off' };

  let body: unknown;
  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: question.rules }] },
        contents: [{ role: 'user', parts: question.parts }],
        generationConfig: {
          temperature: question.temperature,
          maxOutputTokens: question.maxOutputTokens,
          responseMimeType: 'application/json',
          responseSchema: question.schema,
        },
      }),
      signal: AbortSignal.timeout(question.timeoutMs),
    });
    if (!response.ok) {
      console.error('Gemini answered', response.status, (await response.text()).slice(0, 500));
      return { ok: false, why: 'refused' };
    }
    body = await response.json();
  } catch (error) {
    console.error('Gemini did not answer', error instanceof Error ? error.name : '');
    return { ok: false, why: error instanceof SyntaxError ? 'garbled' : 'timeout' };
  }

  const candidate = isRecord(body) && Array.isArray(body.candidates) ? body.candidates[0] : null;
  const content = isRecord(candidate) && isRecord(candidate.content) ? candidate.content.parts : null;
  const text = Array.isArray(content)
    ? content.map((part) => (isRecord(part) && part.thought !== true && typeof part.text === 'string' ? part.text : ''))
      .join('')
    : '';
  const finish = isRecord(candidate) ? candidate.finishReason : null;
  if (!text) {
    console.error('Gemini gave no text', String(finish));
    return { ok: false, why: finish === 'MAX_TOKENS' ? 'garbled' : 'blocked' };
  }
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    console.error('Gemini gave broken JSON', String(finish));
    return { ok: false, why: 'garbled' };
  }
}

/**
 * Text from outside made safe to store and show: no control or direction characters, no addresses,
 * one line, cut at a word.
 */
export function tidy(text: unknown, max: number): string {
  if (typeof text !== 'string') return '';
  const line = text
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, ' ')
    .replace(/(?:https?:\/\/|www\.)\S+/gi, ' ')
    .replace(/[<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const letters = [...line];
  if (letters.length <= max) return line;
  const cut = letters.slice(0, max - 1).join('');
  const space = cut.lastIndexOf(' ');
  return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}
