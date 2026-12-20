import { describe, expect, it } from 'vitest';
import { assessSourceHealth, overdueAllowanceMs, type SourceHealthInput } from './source-health';

const NOW = new Date('2026-03-10T12:00:00Z');
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();

function source(overrides: Partial<SourceHealthInput> = {}): SourceHealthInput {
  return {
    is_enabled: true,
    scrape_frequency_hours: 24,
    last_success_at: hoursAgo(3),
    scrape_alert_kind: null,
    scrape_alert_message: null,
    ...overrides,
  };
}

describe('assessSourceHealth', () => {
  it('is ok inside the interval', () => {
    expect(assessSourceHealth(source(), NOW).state).toBe('ok');
  });

  it('tolerates a late cron within the allowance', () => {
    expect(assessSourceHealth(source({ last_success_at: hoursAgo(24 + 5) }), NOW).state).toBe('ok');
  });

  it('flags a source that has not refreshed within its interval', () => {
    const health = assessSourceHealth(source({ last_success_at: hoursAgo(24 + 8) }), NOW);
    expect(health.state).toBe('overdue');
    expect(health.severity).toBe('warning');
    expect(health.message).toContain('32 h');
  });

  it('uses the allowance of at least two hours for short intervals', () => {
    expect(overdueAllowanceMs(1)).toBe(2 * 3_600_000);
    const late = source({ scrape_frequency_hours: 1, last_success_at: hoursAgo(2.5) });
    expect(assessSourceHealth(late, NOW).state).toBe('ok');
    expect(assessSourceHealth({ ...late, last_success_at: hoursAgo(3.5) }, NOW).state).toBe('overdue');
  });

  it('says a never-read source has never been read', () => {
    expect(assessSourceHealth(source({ last_success_at: null }), NOW).state).toBe('never');
  });

  it('treats an unparseable timestamp as never read rather than healthy', () => {
    expect(assessSourceHealth(source({ last_success_at: 'garbage' }), NOW).state).toBe('never');
  });

  it('does not expect a disabled source to refresh', () => {
    expect(assessSourceHealth(source({ is_enabled: false, last_success_at: null }), NOW).state).toBe('disabled');
  });

  it('raises an error alert for an empty or collapsed run even when the last success is recent', () => {
    for (const kind of ['empty', 'drop'] as const) {
      const health = assessSourceHealth(
        source({ scrape_alert_kind: kind, scrape_alert_message: 'Read 0 products.' }),
        NOW
      );
      expect(health.state).toBe('alert');
      expect(health.severity).toBe('error');
      expect(health.message).toBe('Read 0 products.');
    }
  });

  it('shows a partial run as a warning, not an error', () => {
    const health = assessSourceHealth(source({ scrape_alert_kind: 'partial' }), NOW);
    expect(health.state).toBe('alert');
    expect(health.severity).toBe('warning');
  });

  it('puts overdue ahead of a partial alert', () => {
    const health = assessSourceHealth(
      source({ scrape_alert_kind: 'partial', last_success_at: hoursAgo(100) }),
      NOW
    );
    expect(health.state).toBe('overdue');
  });
});
