import React from 'react';
import { NavLink } from 'react-router-dom';
import { LayoutDashboard, ShoppingCart, ListChecks, Users, Menu, Bell, MoreHorizontal } from 'lucide-react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { useI18n } from '@/i18n/i18n-context';
import type { MessageKey } from '@/i18n/messages/en';

// Four everyday destinations plus "More". History, Notifications and Profile
// live in the drawer that "More" opens (and Notifications also has the header bell).
const mobileNavItems: { to: string; icon: typeof LayoutDashboard; label: MessageKey }[] = [
  { to: '/', icon: LayoutDashboard, label: 'nav.home' },
  { to: '/catalogue', icon: ShoppingCart, label: 'nav.catalogueShort' },
  { to: '/lists', icon: ListChecks, label: 'nav.listsShort' },
  { to: '/shared', icon: Users, label: 'nav.sharedShort' },
];

interface MobileNavigationProps {
  onMenuClick: () => void;
  unreadNotifications: number;
}

export function MobileNavigation({ onMenuClick, unreadNotifications }: MobileNavigationProps) {
  const { t } = useI18n();
  return (
    <nav
      aria-label={t('nav.primary')}
      className="lg:hidden fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mx-auto max-w-md rounded-full bg-foreground text-background shadow-dock"
    >
      <div className="flex items-center justify-around h-16 px-2">
        {mobileNavItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) =>
              cn(
                'flex flex-col items-center justify-center gap-0.5 px-2 min-h-11 min-w-16 rounded-full transition-colors',
                isActive ? 'text-background' : 'text-background/60'
              )
            }
          >
            {({ isActive }) => (
              <>
                <span className="relative flex items-center justify-center h-8 w-14 rounded-full">
                  {isActive && (
                    <motion.span
                      layoutId="dock-pill"
                      className="absolute inset-0 rounded-full bg-primary-600"
                      transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                    />
                  )}
                  <motion.span
                    className="relative flex"
                    animate={isActive ? { y: [0, -4, 0], scale: [1, 1.2, 1] } : { y: 0, scale: 1 }}
                    transition={{ duration: 0.45 }}
                  >
                    <item.icon className={cn('w-5 h-5', isActive && 'text-white')} aria-hidden="true" />
                  </motion.span>
                </span>
                <span className="text-xs font-medium">{t(item.label)}</span>
              </>
            )}
          </NavLink>
        ))}
        <button
          type="button"
          onClick={onMenuClick}
          aria-label={
            unreadNotifications > 0
              ? t('nav.moreUnread', { count: unreadNotifications })
              : t('nav.more')
          }
          className="flex flex-col items-center justify-center gap-0.5 px-2 min-h-11 min-w-16 rounded-full text-background/60 transition-colors hover:text-background"
        >
          <span className="relative flex items-center justify-center h-8 w-14">
            <MoreHorizontal className="w-5 h-5" aria-hidden="true" />
            {unreadNotifications > 0 && (
              <span className="absolute top-0 end-2 flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-accent text-white text-xs font-bold leading-none">
                {unreadNotifications > 9 ? '9+' : unreadNotifications}
              </span>
            )}
          </span>
          <span className="text-xs font-medium">{t('nav.more')}</span>
        </button>
      </div>
    </nav>
  );
}

interface AppHeaderProps {
  onMenuClick: () => void;
  title?: string;
  unreadNotifications: number;
}

export function AppHeader({ onMenuClick, title, unreadNotifications }: AppHeaderProps) {
  const { t } = useI18n();
  return (
    <header className="lg:hidden sticky top-0 z-30 flex items-center h-14 px-3 bg-muted/80 backdrop-blur">
      <button
        onClick={onMenuClick}
        className="flex items-center justify-center w-11 h-11 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted"
        aria-label={t('nav.openMenu')}
      >
        <Menu className="w-5 h-5" aria-hidden="true" />
      </button>

      {title ? (
        <h1 className="ms-2 text-base font-semibold">{title}</h1>
      ) : (
        <span className="ms-2 font-display text-base font-semibold tracking-tight">{t('brand.name')}</span>
      )}

      <div className="ms-auto flex items-center">
        <NavLink
          to="/notifications"
          className="relative flex items-center justify-center w-11 h-11 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted"
          aria-label={
            unreadNotifications > 0
              ? t('nav.notificationsUnread', { count: unreadNotifications })
              : t('nav.notifications')
          }
        >
          <Bell className="w-5 h-5" aria-hidden="true" />
          {unreadNotifications > 0 && (
            <span className="absolute top-1.5 end-1.5 flex items-center justify-center min-w-5 h-5 px-1 rounded-full bg-accent text-white text-xs font-bold">
              {unreadNotifications}
            </span>
          )}
        </NavLink>
      </div>
    </header>
  );
}
