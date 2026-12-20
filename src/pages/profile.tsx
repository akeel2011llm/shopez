import React from 'react';
import { User, Mail, AtSign, Calendar, LogOut, Languages, Banknote, Globe } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { PageHero } from '@/components/ui/page-hero';
import { Reveal } from '@/components/ui/motion';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useAuth } from '@/contexts/auth-context';
import { LanguageSwitcher } from '@/components/ui/language-switcher';
import { useI18n } from '@/i18n/i18n-context';

interface DetailRowProps {
  icon: typeof User;
  label: string;
  value: string;
  badge?: string;
}

function DetailRow({ icon: Icon, label, value, badge }: DetailRowProps) {
  return (
    <div className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
      <div className="w-10 h-10 rounded-xl bg-primary-50 text-primary-700 flex items-center justify-center shrink-0">
        <Icon className="w-5 h-5" aria-hidden="true" />
      </div>
      <div className="flex-1 min-w-0">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="text-sm font-medium truncate">{value}</dd>
      </div>
      {badge && <Badge variant="secondary">{badge}</Badge>}
    </div>
  );
}

export function ProfilePage() {
  const { user, logout } = useAuth();
  const { t, formatDate } = useI18n();
  const isAdmin = user?.role === 'admin';

  return (
    <div className="max-w-2xl mx-auto space-y-5 animate-fade-in">
      <PageHero
        art="profile"
        eyebrow={isAdmin ? t('profile.administrator') : t('profile.yourAccount')}
        title={t('profile.title')}
        description={t('profile.description')}
      />

      <Reveal>
        <section className="flex items-center gap-4 rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-6">
          <Avatar className="w-16 h-16 shrink-0 ring-4 ring-tile-peach">
            <AvatarFallback name={user?.display_name} />
          </Avatar>
          <div className="min-w-0">
            <h2 className="truncate font-display text-2xl font-bold">{user?.display_name}</h2>
            <p className="truncate text-sm text-muted-foreground">{user?.email}</p>
            <Badge variant="secondary" className="mt-2">
              {isAdmin ? t('profile.administrator') : t('profile.user')}
            </Badge>
          </div>
        </section>
      </Reveal>

      <Card>
        <CardHeader>
          <CardTitle className="font-display text-lg">{t('profile.accountDetails')}</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="divide-y divide-border">
            <DetailRow icon={User} label={t('profile.displayName')} value={user?.display_name ?? t('common.notSet')} />
            <DetailRow icon={Mail} label={t('profile.email')} value={user?.email ?? t('common.notSet')} />
            <DetailRow icon={AtSign} label={t('profile.username')} value={user?.username || t('common.notSet')} />
            <DetailRow
              icon={Calendar}
              label={t('profile.memberSince')}
              value={user?.created_at ? formatDate(user.created_at) : t('common.notAvailable')}
            />
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="font-display text-lg">{t('profile.preferences')}</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="divide-y divide-border">
            <div className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
              <div className="w-10 h-10 rounded-xl bg-primary-50 text-primary-700 flex items-center justify-center shrink-0">
                <Languages className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="flex-1 min-w-40">
                <dt className="text-xs text-muted-foreground">{t('profile.language')}</dt>
                <dd className="text-xs text-muted-foreground mt-0.5">{t('profile.languageHint')}</dd>
              </div>
              <LanguageSwitcher />
            </div>
            <DetailRow icon={Banknote} label={t('profile.currency')} value={t('profile.currencyValue')} badge="BHD" />
            <DetailRow icon={Globe} label={t('profile.timezone')} value={t('profile.timezoneValue')} />
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-4 space-y-2">
          <Button variant="outline" className="w-full justify-start h-11">
            {t('profile.changePassword')}
          </Button>
          <Button variant="destructive" className="w-full justify-start h-11" onClick={logout}>
            <LogOut className="w-4 h-4 me-2" aria-hidden="true" />
            {t('profile.signOut')}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
