// The dashboard reads the same data as the screens it links to: visible
// lists with their real item counts, the caller's own notifications, and the
// prices a worker has actually observed. Nothing here is a sample, and a tile
// that has nothing to show says so rather than showing a zero that looks like
// a measurement.

import React from 'react';
import { Link } from 'react-router-dom';
import {
  ListChecks, ShoppingCart, TrendingUp, Package, Plus,
  ArrowRight, Clock, Users, CheckCircle2, AlertCircle
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { EmptyState } from '@/components/ui/empty-state';
import { CountUp, Lift, Sparkle, Stagger, StaggerItem } from '@/components/ui/motion';
import { useI18n } from '@/i18n/i18n-context';
import type { MessageKey } from '@/i18n/messages/en';
import { useAuth } from '@/contexts/auth-context';
import { useAsync } from '@/lib/use-async';
import { listVisibleListsWithTotals } from '@/lib/lists';
import { listNotifications } from '@/lib/notifications';
import { listOffers } from '@/lib/offers';
import { useOfferLabels } from '@/i18n/use-offer-labels';
import { ListSkeleton } from '@/components/ui/skeleton';

export function DashboardPage() {
  const { user } = useAuth();
  const { t, tp, formatBHD, formatRelativeTime } = useI18n();
  const { priceLabel } = useOfferLabels();
  const hour = new Date().getHours();
  const greeting = hour < 12 ? t('dashboard.greeting.morning') : hour < 17 ? t('dashboard.greeting.afternoon') : t('dashboard.greeting.evening');
  const lists = useAsync(() => listVisibleListsWithTotals(), []);
  const notifications = useAsync(() => listNotifications(5), []);
  const offers = useAsync(() => listOffers({ limit: 5 }), []);

  const allLists = lists.data ?? [];
  const activeLists = allLists.filter(l => l.status === 'active' || l.status === 'shopping');
  const completedLists = allLists.filter(l => l.status === 'completed');

  const stats = {
    activeLists: activeLists.length,
    completed: completedLists.length,
    // What was actually recorded as paid, across every list the caller can
    // see. There is no estimate here because nothing estimates yet.
    totalSpent: allLists.reduce((sum, l) => sum + (l.actual_total ?? 0), 0),
    offers: (offers.data ?? []).length,
  };

  return (
    <Stagger className="space-y-6">
      <StaggerItem>
        <section className="grid md:grid-cols-5 gap-3">
          <div className="relative md:col-span-3 rounded-3xl bg-background shadow-card p-6 sm:p-9 flex flex-col justify-between gap-8 overflow-hidden">
            <Sparkle className="absolute top-6 end-8 w-5 h-5 text-primary-500" />
            <Sparkle className="absolute top-16 end-20 w-3 h-3 text-foreground" delay={1.2} />
            <div className="min-w-0">
              <p className="inline-flex items-center rounded-full bg-tile-butter px-3 py-1 text-sm font-semibold">
                {greeting}
              </p>
              <h1 className="mt-4 text-5xl sm:text-7xl truncate">
                {user?.display_name?.split(' ')[0] ?? t('brand.name')}
                <span className="text-primary-500">.</span>
              </h1>
              <p className="mt-3 text-base text-muted-foreground max-w-prose">
                {lists.loading
                  ? t('dashboard.loadingLists')
                  : activeLists.length > 0
                    ? tp('dashboard.activeSummary', activeLists.length)
                    : t('dashboard.noActive')}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="brand" size="xl">
                <Link to="/lists/new">
                  <Plus className="w-4 h-4 me-2" aria-hidden="true" />
                  {t('dashboard.newList')}
                </Link>
              </Button>
              <Button asChild variant="outline" size="xl">
                <Link to="/catalogue">
                  <ShoppingCart className="w-4 h-4 me-2" aria-hidden="true" />
                  {t('dashboard.browseProducts')}
                </Link>
              </Button>
            </div>
          </div>
          <div className="md:col-span-2 rounded-3xl bg-tile-peach overflow-hidden aspect-[16/10] md:aspect-auto md:min-h-72 relative">
            <div className="absolute inset-0 animate-bob">
              <img
                src="/illustrations/hero-basket.png"
                alt=""
                width={1408}
                height={768}
                className="w-full h-full object-cover scale-125"
              />
            </div>
          </div>
        </section>
      </StaggerItem>

      <StaggerItem>
        <dl className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: t('dashboard.stat.active'), value: stats.activeLists, icon: ListChecks, tone: 'bg-tile-sky' },
            { label: t('dashboard.stat.completed'), value: stats.completed, icon: CheckCircle2, tone: 'bg-tile-mint' },
            { label: t('dashboard.stat.spent'), value: stats.totalSpent, icon: TrendingUp, tone: 'bg-tile-butter', money: true },
            { label: t('dashboard.stat.prices'), value: stats.offers, icon: Package, tone: 'bg-tile-lilac', pending: offers.loading },
          ].map(({ label, value, icon: Icon, tone, money, pending }) => (
            <Lift key={label} className={`rounded-3xl p-5 flex flex-col justify-between gap-6 min-h-36 ${tone}`}>
              <dt className="flex items-center gap-2 text-sm font-semibold">
                <span className="flex items-center justify-center w-8 h-8 rounded-full bg-background">
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </span>
                {label}
              </dt>
              <dd className="font-display text-3xl sm:text-4xl font-bold break-words">
                {pending ? '—' : <CountUp value={value} format={money ? formatBHD : undefined} />}
              </dd>
            </Lift>
          ))}
        </dl>
      </StaggerItem>

      {/* Active Shopping Lists */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-base">{t('dashboard.activeListsTitle')}</CardTitle>
          <Button variant="ghost" size="sm" asChild>
            <Link to="/lists">
              {t('common.viewAll')} <ArrowRight className="w-4 h-4 ms-1 rtl:-scale-x-100" aria-hidden="true" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {lists.error && (
            <div role="alert" className="flex items-center justify-between gap-3 text-sm text-accent">
              <span className="break-words">{lists.error}</span>
              <Button variant="outline" size="sm" onClick={lists.reload}>{t('common.tryAgain')}</Button>
            </div>
          )}
          {lists.loading && allLists.length === 0 && (
            <ListSkeleton rows={2} label={t('dashboard.loadingLists')} />
          )}
          {activeLists.map((list) => {
            const count = list.item_count ?? 0;
            const purchased = list.purchased_count ?? 0;
            const progress = count ? Math.round((purchased / count) * 100) : 0;
            return (
              <Link key={list.id} to={`/lists/${list.id}`} className="block">
                <div className="flex items-center gap-4 p-3 rounded-lg border border-border hover:bg-muted/50 transition-colors">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-medium text-sm truncate">{list.name}</h3>
                      <Badge variant={list.status === 'shopping' ? 'success' : 'secondary'}>
                        {t(`status.${list.status}` as MessageKey)}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {t('dashboard.progress', { purchased, count })}
                      {(list.actual_total ?? 0) > 0 && ` • ${formatBHD(list.actual_total)}`}
                    </p>
                    <div className="mt-2">
                      <Progress value={progress} className="h-1.5" />
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-muted-foreground shrink-0 rtl:-scale-x-100" aria-hidden="true" />
                </div>
              </Link>
            );
          })}
          {!lists.loading && !lists.error && activeLists.length === 0 && (
            <EmptyState
              illustration="list"
              title={t('dashboard.emptyTitle')}
              description={t('dashboard.emptyDesc')}
              action={
                <Button variant="brand" asChild>
                  <Link to="/lists/new">{t('dashboard.createFirst')}</Link>
                </Button>
              }
            />
          )}
        </CardContent>
      </Card>

      {/* Two Column: Recent Activity & Notifications */}
      <div className="grid md:grid-cols-2 gap-6">
        {/* Prices the worker has actually read */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-base">{t('dashboard.recentPrices')}</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/catalogue">{t('dashboard.browseAll')}</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {offers.error ? (
              <p className="text-sm text-accent break-words">{offers.error}</p>
            ) : offers.loading ? (
              <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
            ) : (offers.data ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t('dashboard.noPrices')}
              </p>
            ) : (
              (offers.data ?? []).map((offer) => (
                <Link
                  key={offer.id}
                  to="/catalogue"
                  className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50"
                >
                  <div className="w-11 h-11 rounded-lg bg-muted flex items-center justify-center overflow-hidden shrink-0">
                    {offer.image_url
                      ? <img src={offer.image_url} alt="" loading="lazy" referrerPolicy="no-referrer" className="w-full h-full object-contain" />
                      : <Package className="w-5 h-5 text-muted-foreground" aria-hidden="true" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{offer.name}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {offer.store}
                      {offer.freshness !== 'fresh' && ` • ${t('dashboard.lastKnown')}`}
                    </p>
                  </div>
                  <p className="text-sm font-semibold text-primary-600 shrink-0">{priceLabel(offer)}</p>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        {/* Notifications */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-base">{t('dashboard.recentNotifications')}</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/notifications">{t('common.viewAll')}</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {notifications.error && (
              <p className="text-sm text-accent break-words">{notifications.error}</p>
            )}
            {notifications.loading && <p className="text-sm text-muted-foreground">{t('common.loading')}</p>}
            {!notifications.loading && !notifications.error && (notifications.data ?? []).length === 0 && (
              <EmptyState illustration="notifications" title={t('dashboard.allQuiet')} description={t('dashboard.nothingToCatchUp')} />
            )}
            {(notifications.data ?? []).map((notif) => (
              <div key={notif.id} className={`flex items-start gap-3 p-2 rounded-lg ${!notif.is_read ? 'bg-primary-50/50' : ''}`}>
                <div className={`p-1.5 rounded-full ${
                  notif.type === 'item_purchased' ? 'bg-primary-100 text-primary-700' :
                  notif.type === 'list_completed' ? 'bg-primary-100 text-primary-700' :
                  'bg-muted text-muted-foreground'
                }`}>
                  {notif.type === 'item_purchased' ? <CheckCircle2 className="w-3.5 h-3.5" /> :
                   notif.type === 'list_completed' ? <ListChecks className="w-3.5 h-3.5" /> :
                   <AlertCircle className="w-3.5 h-3.5" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium">{notif.title}</p>
                  <p className="text-xs text-muted-foreground truncate">{notif.message}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{formatRelativeTime(notif.created_at)}</p>
                </div>
                {!notif.is_read && <div className="w-2 h-2 rounded-full bg-primary-600 mt-2 shrink-0" />}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </Stagger>
  );
}
