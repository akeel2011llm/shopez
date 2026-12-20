// ===========================================
// Is a source refreshing when it should?
// ===========================================
//
// Pure, so it can be tested without a database or a clock. The admin page
// shows the result; it never decides anything from it.
//
// Two different silences are told apart:
//   * overdue  - nothing has read this source within its interval. GitHub's
//     cron can be delayed or dropped, and a worker that is not running looks
//     exactly like a worker with nothing to do.
//   * alert    - a run happened but what it read looks wrong (0 products, a
//     collapse, or only part of the catalogue). The old prices were kept.

export type SourceHealthState = 'disabled' | 'never' | 'ok' | 'overdue' | 'alert';

export interface SourceHealthInput {
  is_enabled: boolean;
  scrape_frequency_hours: number;
  last_success_at: string | null;
  scrape_alert_kind: 'partial' | 'empty' | 'drop' | null;
  scrape_alert_message: string | null;
  created_at?: string | null;
}

export interface SourceHealth {
  state: SourceHealthState;
  /** One plain sentence for the administrator. */
  message: string;
  /** Only an empty/drop alert means the current prices may be going stale. */
  severity: 'none' | 'warning' | 'error';
}

const HOUR_MS = 60 * 60 * 1000;

/**
 * How long past its interval a source may go before it is called overdue.
 * A scheduled GitHub run can start several minutes late and the worker
 * takes time to finish, so the allowance is a quarter of the interval, never
 * less than two hours.
 */
export function overdueAllowanceMs(intervalHours: number): number {
  return Math.max(2 * HOUR_MS, (intervalHours * HOUR_MS) / 4);
}

/** Milliseconds since the last successful refresh, or null when there has not been one. */
export function msSinceSuccess(lastSuccessAt: string | null, now: Date): number | null {
  if (!lastSuccessAt) return null;
  const at = Date.parse(lastSuccessAt);
  if (Number.isNaN(at)) return null;
  return Math.max(0, now.getTime() - at);
}

export function assessSourceHealth(source: SourceHealthInput, now: Date = new Date()): SourceHealth {
  if (!source.is_enabled) {
    return { state: 'disabled', message: 'Disabled, so it is not expected to refresh.', severity: 'none' };
  }

  // A run that read nothing or collapsed is the loudest signal: selectors
  // have probably stopped matching.
  if (source.scrape_alert_kind === 'empty' || source.scrape_alert_kind === 'drop') {
    return {
      state: 'alert',
      message:
        source.scrape_alert_message ??
        'The last run read far fewer products than usual. The previous prices were kept.',
      severity: 'error',
    };
  }

  const age = msSinceSuccess(source.last_success_at, now);
  const interval = source.scrape_frequency_hours * HOUR_MS;

  if (age === null) {
    return {
      state: 'never',
      message: 'This website has never been read successfully.',
      severity: 'warning',
    };
  }

  if (age > interval + overdueAllowanceMs(source.scrape_frequency_hours)) {
    const hours = Math.floor(age / HOUR_MS);
    return {
      state: 'overdue',
      message: `Not refreshed for ${hours} h, but it should refresh every ${source.scrape_frequency_hours} h. The scheduled run may have been delayed or dropped; use Refresh now.`,
      severity: 'warning',
    };
  }

  if (source.scrape_alert_kind === 'partial') {
    return {
      state: 'alert',
      message:
        source.scrape_alert_message ?? 'The last run did not cover the whole website. Unseen prices were left as they were.',
      severity: 'warning',
    };
  }

  return { state: 'ok', message: 'Refreshing on schedule.', severity: 'none' };
}
