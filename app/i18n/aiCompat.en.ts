/** English copy of the compatibility-mode switch on /dev/ai; must mirror aiCompat.id.ts key for key. */

import type { aiCompatId } from './aiCompat.id';
import type { Messages } from './types';

export const aiCompatEn = {
  label: 'Compatibility mode (send instructions in the user message)',
  description:
    'For proxies that drop the system prompt. The instructions are sent inside the first user message. Slightly weaker against prompt injection, so turn it on only when the connection test shows the system prompt is ignored.',
  systemIgnored: 'The provider ignores the system prompt. Turn on compatibility mode.',
  instructionsIgnored:
    'The provider did not follow the instructions even with compatibility mode on. Try another model.',
} satisfies Messages<typeof aiCompatId>;
