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
import { formatRelativeTime } from '@/lib/utils';
import { listAccounts, setApproval, type AccountRow } from '@/lib/users';

type Filter = ApprovalStatus | 'all';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'pending', label: 'Waiting' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Declined' },
  { value: 'all', label: 'Everyone' },
];

const STATUS_BADGE: Record<ApprovalStatus, { label: string; variant: 'warning' | 'success' | 'error' }> = {
  pending: { label: 'Waiting', variant: 'warning' },
  approved: { label: 'Approved', variant: 'success' },
  rejected: { label: 'Declined', variant: 'error' },
};

interface PendingDecision {
  account: AccountRow;
  status: ApprovalStatus;
}

export function AdminUsersPage() {
  const { user: me } = useAuth();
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
          ? `${account.display_name} can now sign in.`
          : `${account.display_name} was declined and can no longer sign in.`,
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
        eyebrow="Administration"
        title="Account approvals"
        description="People confirm their email first, then wait here until you let them in."
        top={
          <Link to="/admin" className="inline-flex items-center min-h-11 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="w-4 h-4 mr-1" aria-hidden="true" />
            Control room
          </Link>
        }
      />

      <div role="tablist" aria-label="Filter accounts" className="flex gap-2 overflow-x-auto pb-1">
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
            {label}
            <span className="ml-2 tabular-nums opacity-80">{accounts.loading ? '' : counts[value]}</span>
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
                <RefreshCw className="w-4 h-4 mr-2" aria-hidden="true" />
                Retry
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      <section aria-label="Accounts" className="space-y-3">
        {accounts.loading && (
          <div className="space-y-2" role="status" aria-label="Loading accounts">
            {[0, 1, 2].map((i) => <div key={i} className="skeleton h-20 rounded-xl" />)}
          </div>
        )}
        {!accounts.loading && !accounts.error && visible.length === 0 && (
          <Card>
            <CardContent className="p-8 text-center text-sm text-muted-foreground">
              <ShieldCheck className="w-8 h-8 mx-auto mb-3 text-primary-600" aria-hidden="true" />
              {filter === 'pending' ? 'Nobody is waiting for approval.' : 'No accounts in this group.'}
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
                    <Badge variant={badge.variant}>{badge.label}</Badge>
                    {account.role === 'admin' && <Badge variant="secondary">Admin</Badge>}
                    {isSelf && <Badge variant="outline">You</Badge>}
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5 break-all">{account.email}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Signed up {formatRelativeTime(account.created_at)}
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
                        <Check className="w-4 h-4 mr-2" aria-hidden="true" />
                        {busy ? 'Saving…' : 'Approve'}
                      </Button>
                    )}
                    {account.approval_status !== 'rejected' && (
                      <Button
                        variant="outline"
                        className="min-h-11 flex-1 sm:flex-none"
                        disabled={busy}
                        onClick={() => setConfirming({ account, status: 'rejected' })}
                      >
                        <X className="w-4 h-4 mr-2" aria-hidden="true" />
                        {account.approval_status === 'approved' ? 'Revoke' : 'Decline'}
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
              {confirming?.account.approval_status === 'approved' ? 'Revoke access?' : 'Decline this account?'}
            </DialogTitle>
            <DialogDescription>
              {confirming?.account.display_name} ({confirming?.account.email}) will not be able to use ShopEz.
              You can approve them again later.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" className="min-h-11" onClick={() => setConfirming(null)}>
              Keep as is
            </Button>
            <Button
              className="min-h-11"
              disabled={busyId !== null}
              onClick={() => confirming && void decide(confirming.account, confirming.status)}
            >
              {confirming?.account.approval_status === 'approved' ? 'Revoke access' : 'Decline'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
