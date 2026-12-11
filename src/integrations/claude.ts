import Anthropic from '@anthropic-ai/sdk';
import { ADJUST_SCHEMA, CoachAnswer, parseCoachText } from '../domain/adjust';
import { ADJUST_FORMAT, REVIEW_TASK } from '../lib/reviewPrompt';

/**
 * One-tap coach check: the person's own Claude API key (stored only on this device) is used to
 * ask Claude for a review plus the adjustment block, as structured output.
 */
export async function askClaude(apiKey: string, planText: string): Promise<CoachAnswer> {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 1 });
  try {
    const stream = client.beta.messages.stream({
      model: 'claude-opus-5-5',
      max_tokens: 32000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      thinking: { type: 'adaptive' },
      output_config: { effort: 'high', format: { type: 'json_schema', schema: ADJUST_SCHEMA as unknown as Record<string, unknown> } },
      system: `${REVIEW_TASK}\n\n${ADJUST_FORMAT}\n\nAntwoord uitsluitend met de JSON. "punten" bevat je bevindingen per onderdeel, elk met OK / klein probleem / groot probleem.`,
      messages: [{ role: 'user', content: planText }],
    });
    const msg = await stream.finalMessage();
    if (msg.stop_reason === 'refusal') throw new Error('refusal');
    if (msg.stop_reason === 'max_tokens') throw new Error('long');
    const text = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
    const r = parseCoachText(text);
    if (!r.answer) throw new Error('format');
    return r.answer;
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error('key');
    if (e instanceof Anthropic.PermissionDeniedError) throw new Error('key');
    if (e instanceof Anthropic.RateLimitError) throw new Error('rate');
    if (e instanceof Anthropic.APIError && e.status === 400 && /credit|balance|billing/i.test(e.message)) throw new Error('credit');
    if (e instanceof Anthropic.APIConnectionError) throw new Error('net');
    throw e;
  }
}

export function claudeError(e: unknown): string {
  const m = e instanceof Error ? e.message : '';
  return m === 'key' ? 'Je Claude-sleutel werkt niet. Controleer hem bij Instellingen › AI-coach.'
    : m === 'credit' ? 'Je Claude-account heeft geen tegoed meer. Vul aan op platform.claude.com › Billing.'
    : m === 'rate' ? 'Claude is even druk. Probeer over een minuut opnieuw.'
    : m === 'net' ? 'Kon Claude niet bereiken. Controleer je verbinding.'
    : m === 'refusal' ? 'De AI wilde dit schema niet beoordelen. Probeer de kopieer-manier.'
    : m === 'format' || m === 'long' ? 'Het antwoord van de AI was onvolledig. Probeer opnieuw.'
    : 'De AI-controle lukte niet. Probeer opnieuw.';
}
