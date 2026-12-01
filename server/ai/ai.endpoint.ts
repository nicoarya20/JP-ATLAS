/** The exact URL each adapter calls for a base URL; pure, so the settings form can show it too. */

const MESSAGES_PATH = '/v1/messages';
const CHAT_PATH = '/chat/completions';

function trimmed(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '');
}

/**
 * The Anthropic Messages endpoint. A bare host gets `/v1/messages`; a base that already ends in
 * `/v1` (common for company gateways) gets `/messages` so the version segment is not doubled.
 */
export function messagesUrl(baseUrl: string): string {
  const base = trimmed(baseUrl);
  return base.endsWith('/v1') ? `${base}/messages` : `${base}${MESSAGES_PATH}`;
}

/** The OpenAI-compatible Chat Completions endpoint; the base already carries its version segment. */
export function chatUrl(baseUrl: string): string {
  return `${trimmed(baseUrl)}${CHAT_PATH}`;
}

/** The URL requests go to for `adapter` and `baseUrl`. */
export function endpointUrl(adapter: string, baseUrl: string): string {
  return adapter === 'anthropic_messages' ? messagesUrl(baseUrl) : chatUrl(baseUrl);
}
