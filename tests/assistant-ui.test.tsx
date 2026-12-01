import { describe, expect, it } from 'bun:test';
import { AssistantButton } from '../app/components/assistant/AssistantButton';
import {
  formatResetAt,
  quotaMessage,
  usageText,
} from '../app/components/assistant/assistant-format';
import { isQuotaUsedUp, QuotaNotice } from '../app/components/assistant/QuotaNotice';
import { renderUi } from './support/render-ui';

const ON = { enabled: true, limit: 30, used: 3, resetAt: '2026-12-02T00:00:00.000Z' }; // test-only

describe('assistant UI', () => {
  it('renders the header button labelled Asisten and a mobile icon button', async () => {
    const html = await renderUi(<AssistantButton />);
    expect(html).toContain('Asisten');
    expect(html).toContain('aria-label="Buka Asisten"');
  });

  it('shows the usage counter while under the limit', async () => {
    const html = await renderUi(<QuotaNotice status={ON} />);
    expect(html).toContain('3/30 pesan hari ini');
  });

  it('shows the daily-limit alert with the reset time when used up', async () => {
    const html = await renderUi(<QuotaNotice status={{ ...ON, used: 30 }} />);
    expect(html).toContain('Batas pesan harian tercapai');
    expect(html).toContain('Coba lagi setelah');
  });

  it('shows the limit alert from a 403 reset time even if status is stale', async () => {
    const html = await renderUi(
      <QuotaNotice status={ON} exceededResetAt="2026-12-02T00:00:00.000Z" />,
    );
    expect(html).toContain('Batas pesan harian tercapai');
  });

  it('shows the off notice when the assistant is disabled', async () => {
    const html = await renderUi(<QuotaNotice status={{ ...ON, enabled: false }} />);
    expect(html).toContain('Asisten sedang nonaktif');
  });

  it('formats helpers', () => {
    expect(usageText(1, 5)).toBe('1/5 pesan hari ini');
    expect(formatResetAt(undefined)).toBe('besok');
    expect(formatResetAt('bukan tanggal')).toBe('besok');
    expect(quotaMessage('2026-12-02T10:30:00.000Z')).toContain('Des');
    expect(isQuotaUsedUp(undefined)).toBe(false);
    expect(isQuotaUsedUp({ ...ON, used: 30 })).toBe(true);
  });
});
