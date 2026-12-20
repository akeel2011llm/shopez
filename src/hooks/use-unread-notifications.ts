import React from 'react';
import { useLocation } from 'react-router-dom';
import { useAsync } from '@/lib/use-async';
import { countUnread } from '@/lib/notifications';

const REFRESH_MS = 60_000;

/**
 * The number of unread notifications for the badge in the navigation.
 *
 * Refreshes on navigation, when the tab becomes visible again and once a
 * minute. A failed count shows no badge rather than a wrong one.
 */
export function useUnreadNotifications(): number {
  const { pathname } = useLocation();
  const { data, reload } = useAsync(countUnread, [pathname]);

  React.useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') reload();
    };
    document.addEventListener('visibilitychange', onVisible);
    const timer = window.setInterval(onVisible, REFRESH_MS);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(timer);
    };
  }, [reload]);

  return data ?? 0;
}
