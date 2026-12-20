import React from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Check, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { PageHero } from '@/components/ui/page-hero';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { useAuth, type ApprovalStatus } from '@/contexts/auth-context';
import { useAsync } from '@/lib/use-async';
import { useI18n } from '@/i18n/i18n-context';
import type { MessageKey } from '@/i18n/messages/en';
import { listAccounts, setApproval, type AccountRow } from '@/lib/users';

type Filter = ApprovalStatus | 'all';

const FILTERS: { value: Filter; label: MessageKey }[] = [
  { value: 'pending', label: 'adminUsers.waiting' },
  { value: 'approved', label: 'adminUsers.approved' },
  { value: 'rejected', label: 'adminUsers.declined' },
  { value: 'all', label: 'adminUsers.everyone' },
];

const STATUS_BADGE: Record<ApprovalStatus, { label: MessageKey; variant: 'warning' | 'success' | 'error' }> = {
  pending: { label: 'adminUsers.waiting', variant: 'warning' },
  approved: { label: 'adminUsers.approved', variant: 'success' },
  rejected: { label: 'adminUsers.declined', variant: 'error' },
};

interface PendingDecision {
  account: AccountRow;
  status: ApprovalStatus;
}

export function AdminUsersPage() {
  const { user: me } = useAuth();
  const { t, formatRelativeTime } = useI18n();
  const accounts = useAsync(listAccounts, []);
  const [filter, setFilter] = React.useState<Filter>('pending');
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [confirming, setConfirming] = React.useState<PendingDecision | null>(null);

  const rows = accounts.data ?? [];
  const counts = React.useMemo(() => {
    const c: Record<Filter, number> = { pending: 0, approved: 0, rejected: 0, all: rows.length };
    for (const r of rows) c[r.approval_status] += 1;
    return c;
  }, [rows]);
  const visible = filter === 'all' ? rows : rows.filter((r) => r.approval_status === filter);

  const decide = async (account: AccountRow, status: ApprovalStatus) => {
    setBusyId(account.id);
    setActionError(null);
    setNotice(null);
    try {
      await setApproval(account.id, status);
      setNotice(
        status === 'approved'
          ? t('adminUsers.approvedNotice', { name: account.display_name })
          : t('adminUsers.declinedNotice', { name: account.display_name }),
      );
      accounts.reload();
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setBusyId(null);
      setConfirming(null);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHero
        art="admin"
        eyebrow={t('nav.admin')}
        title={t('nav.accountApprovals')}
        description={t('adminUsers.description')}
        top={
          <Link to="/admin" className="inline-flex items-center min-h-11 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="w-4 h-4 me-1 rtl:-scale-x-100" aria-hidden="true" />
            {t('adminUsers.back')}
          </Link>
        }
      />

      <div role="tablist" aria-label={t('adminUsers.filterLabel')} className="flex gap-2 overflow-x-auto pb-1">
        {FILTERS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={filter === value}
            onClick={() => setFilter(value)}
            className={`shrink-0 min-h-11 px-4 rounded-full border text-sm font-medium transition-colors ${
              filter === value
                ? 'bg-primary-600 border-primary-600 text-white'
                : 'bg-background border-border text-foreground hover:bg-muted'
            }`}
          >
            {t(label)}
            <span className="ms-2 tabular-nums opacity-80">{accounts.loading ? '' : counts[value]}</span>
          </button>
        ))}
      </div>

      {notice && (
        <p role="status" className="p-3 rounded-lg bg-success-100 text-success-700 text-sm">{notice}</p>
      )}
      {(accounts.error || actionError) && (
        <Card className="border-accent/30" role="alert">
          <CardContent className="p-4 flex items-start gap-3 text-sm text-accent">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            <span className="flex-1">{actionError ?? accounts.error}</span>
            {accounts.error && !actionError && (
              <Button variant="outline" size="sm" className="min-h-11" onClick={accounts.reload}>
                <RefreshCw className="w-4 h-4 me-2" aria-hidden="true" />
                {t('adminUsers.retry')}
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      <section aria-label={t('adminUsers.accounts')} className="space-y-3">
        {accounts.loading && (
          <div className="space-y-2" role="status" aria-label={t('adminUsers.loading')}>
            {[0, 1, 2].map((i) => <div key={i} className="skeleton h-20 rounded-xl" />)}
          </div>
        )}
        {!accounts.loading && !accounts.error && visible.length === 0 && (
          <Card>
            <CardContent className="p-8 text-center text-sm text-muted-foreground">
              <ShieldCheck className="w-8 h-8 mx-auto mb-3 text-primary-600" aria-hidden="true" />
              {filter === 'pending' ? t('adminUsers.nonePending') : t('adminUsers.noneGroup')}
            </CardContent>
          </Card>
        )}
        {visible.map((account) => {
          const badge = STATUS_BADGE[account.approval_status];
          const isSelf = account.id === me?.id;
          const busy = busyId === account.id;
          return (
            <Card key={account.id}>
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-semibold">{account.display_name}</h3>
                    <Badge variant={badge.variant}>{t(badge.label)}</Badge>
                    {account.role === 'admin' && <Badge variant="secondary">{t('adminUsers.admin')}</Badge>}
                    {isSelf && <Badge variant="outline">{t('adminUsers.you')}</Badge>}
                  </div>
                  <p dir="ltr" className="text-xs text-muted-foreground mt-0.5 break-all text-start">{account.email}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t('adminUsers.signedUp', { time: formatRelativeTime(account.created_at) })}
                  </p>
                </div>
                {!isSelf && (
                  <div className="flex gap-2">
                    {account.approval_status !== 'approved' && (
                      <Button
                        className="min-h-11 flex-1 sm:flex-none"
                        disabled={busy}
                        onClick={() => void decide(account, 'approved')}
                      >
                        <Check className="w-4 h-4 me-2" aria-hidden="true" />
                        {busy ? t('adminUsers.saving') : t('adminUsers.approve')}
                      </Button>
                    )}
                    {account.approval_status !== 'rejected' && (
                      <Button
                        variant="outline"
                        className="min-h-11 flex-1 sm:flex-none"
                        disabled={busy}
                        onClick={() => setConfirming({ account, status: 'rejected' })}
                      >
                        <X className="w-4 h-4 me-2" aria-hidden="true" />
                        {account.approval_status === 'approved' ? t('adminUsers.revoke') : t('adminUsers.decline')}
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </section>

      <Dialog open={confirming !== null} onOpenChange={(open) => !open && setConfirming(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {confirming?.account.approval_status === 'approved' ? t('adminUsers.revokeTitle') : t('adminUsers.declineTitle')}
            </DialogTitle>
            <DialogDescription>
              {confirming
                ? t('adminUsers.confirmBody', { name: confirming.account.display_name, email: confirming.account.email })
                : null}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" className="min-h-11" onClick={() => setConfirming(null)}>
              {t('adminUsers.keep')}
            </Button>
            <Button
              className="min-h-11"
              disabled={busyId !== null}
              onClick={() => confirming && void decide(confirming.account, confirming.status)}
            >
              {confirming?.account.approval_status === 'approved' ? t('adminUsers.revokeAccess') : t('adminUsers.decline')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
