import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, Lock, MailWarning, ShoppingBag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/contexts/auth-context';
import { supabase } from '@/lib/supabase/client';
import { useI18n } from '@/i18n/i18n-context';

const MIN_PASSWORD_LENGTH = 8;

/** Supabase reports link problems in the URL hash (implicit flow) or the query (PKCE). */
function readLinkError(): string | null {
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const query = new URLSearchParams(window.location.search);
  const description = params.get('error_description') ?? query.get('error_description');
  if (description) return description.replace(/\+/g, ' ');
  return params.get('error') ?? query.get('error');
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/30 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="w-full max-w-sm">
        <div className="flex justify-center mb-6">
          <div className="w-12 h-12 rounded-xl bg-primary-600 flex items-center justify-center text-white">
            <ShoppingBag className="w-6 h-6" aria-hidden="true" />
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}

function LinkProblem({ message }: { message: string }) {
  const { t } = useI18n();
  return (
    <Card>
      <CardHeader className="text-center pb-2">
        <div className="w-12 h-12 rounded-full bg-accent/10 flex items-center justify-center mx-auto mb-2">
          <MailWarning className="w-6 h-6 text-accent" aria-hidden="true" />
        </div>
        <CardTitle className="text-xl">{t('auth.linkDead')}</CardTitle>
        <CardDescription role="alert">{message}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        <Button className="w-full min-h-11" asChild>
          <Link to="/forgot-password">{t('auth.sendNewLink')}</Link>
        </Button>
        <Button variant="outline" className="w-full min-h-11" asChild>
          <Link to="/login">{t('auth.backToSignIn')}</Link>
        </Button>
      </CardContent>
    </Card>
  );
}

/**
 * Where the password-reset email lands. Supabase signs the user in with a
 * short-lived recovery session; they must choose a new password before that
 * session is used for anything else, so this page lives outside both the
 * protected and the public route guards.
 */
export function ResetPasswordPage() {
  const { updatePassword, logout } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [linkError] = React.useState(readLinkError);
  const [ready, setReady] = React.useState(false);
  const [timedOut, setTimedOut] = React.useState(false);
  const [password, setPassword] = React.useState('');
  const [confirm, setConfirm] = React.useState('');
  const [error, setError] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [done, setDone] = React.useState(false);

  React.useEffect(() => {
    if (linkError) return;
    let active = true;
    // The recovery session is established asynchronously from the URL.
    void supabase.auth.getSession().then(({ data }) => {
      if (active && data.session) setReady(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' || (event === 'SIGNED_IN' && session)) setReady(true);
    });
    const timer = window.setTimeout(() => active && setTimedOut(true), 6000);
    return () => {
      active = false;
      window.clearTimeout(timer);
      listener.subscription.unsubscribe();
    };
  }, [linkError]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(t('auth.useAtLeast', { min: MIN_PASSWORD_LENGTH }));
      return;
    }
    if (password !== confirm) {
      setError(t('auth.twoMismatch'));
      return;
    }
    setSaving(true);
    setError('');
    try {
      await updatePassword(password);
      setDone(true);
      // End the recovery session so the user signs in with the new password.
      await logout();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('auth.updateFailed'));
    } finally {
      setSaving(false);
    }
  };

  if (linkError) {
    return <Shell><LinkProblem message={linkError} /></Shell>;
  }
  if (!ready && timedOut) {
    return <Shell><LinkProblem message={t('auth.linkExpired')} /></Shell>;
  }
  if (!ready) {
    return (
      <Shell>
        <p className="text-center text-sm text-muted-foreground" role="status">{t('auth.checkingLink')}</p>
      </Shell>
    );
  }
  if (done) {
    return (
      <Shell>
        <Card>
          <CardHeader className="text-center pb-2">
            <div className="w-12 h-12 rounded-full bg-success-100 flex items-center justify-center mx-auto mb-2">
              <CheckCircle2 className="w-6 h-6 text-success-700" aria-hidden="true" />
            </div>
            <CardTitle className="text-xl">{t('auth.passwordUpdated')}</CardTitle>
            <CardDescription>{t('auth.signInWithNew')}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button className="w-full min-h-11" onClick={() => navigate('/login', { replace: true })}>
              {t('auth.goSignIn')}
            </Button>
          </CardContent>
        </Card>
      </Shell>
    );
  }

  return (
    <Shell>
      <Card>
        <CardHeader className="text-center pb-2">
          <CardTitle className="text-xl">{t('auth.chooseNew')}</CardTitle>
          <CardDescription>{t('auth.minChars', { min: MIN_PASSWORD_LENGTH })}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {error && (
              <div role="alert" className="p-3 rounded-lg bg-accent/10 border border-accent/30 text-sm text-accent">
                {error}
              </div>
            )}
            <div>
              <label htmlFor="new-password" className="text-sm font-medium mb-1.5 block">{t('auth.newPassword')}</label>
              <div className="relative">
                <Lock className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
                <Input
                  id="new-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="ps-9 text-start"
                  dir="ltr"
                  autoComplete="new-password"
                />
              </div>
            </div>
            <div>
              <label htmlFor="confirm-password" className="text-sm font-medium mb-1.5 block">{t('auth.confirmNew')}</label>
              <div className="relative">
                <Lock className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
                <Input
                  id="confirm-password"
                  type="password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  className="ps-9 text-start"
                  dir="ltr"
                  autoComplete="new-password"
                />
              </div>
            </div>
            <Button type="submit" className="w-full min-h-11" disabled={saving}>
              {saving ? t('auth.saving') : t('auth.updatePassword')}
            </Button>
          </form>
        </CardContent>
      </Card>
    </Shell>
  );
}

/**
 * Where the signup confirmation email lands. Confirming does not grant access:
 * an administrator still has to approve the account, so after confirming we
 * send the user to sign in and the app explains the remaining step.
 */
export function AuthCallbackPage() {
  const { access, isLoading } = useAuth();
  const { t } = useI18n();
  const [linkError] = React.useState(readLinkError);

  if (linkError) {
    return (
      <Shell>
        <Card>
          <CardHeader className="text-center pb-2">
            <div className="w-12 h-12 rounded-full bg-accent/10 flex items-center justify-center mx-auto mb-2">
              <MailWarning className="w-6 h-6 text-accent" aria-hidden="true" />
            </div>
            <CardTitle className="text-xl">{t('auth.confirmFailed')}</CardTitle>
            <CardDescription role="alert">{linkError}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button className="w-full min-h-11" asChild>
              <Link to="/login">{t('auth.signInForNewLink')}</Link>
            </Button>
          </CardContent>
        </Card>
      </Shell>
    );
  }
  if (isLoading) {
    return (
      <Shell>
        <p className="text-center text-sm text-muted-foreground" role="status">{t('auth.confirming')}</p>
      </Shell>
    );
  }

  const waiting = access === 'pending';
  const signedIn = access === 'approved';
  return (
    <Shell>
      <Card>
        <CardHeader className="text-center pb-2">
          <div className="w-12 h-12 rounded-full bg-success-100 flex items-center justify-center mx-auto mb-2">
            <CheckCircle2 className="w-6 h-6 text-success-700" aria-hidden="true" />
          </div>
          <CardTitle className="text-xl">{t('auth.emailConfirmed')}</CardTitle>
          <CardDescription>
            {signedIn
              ? t('auth.allSet')
              : waiting
                ? t('auth.waitApproval')
                : t('auth.signInContinue')}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button className="w-full min-h-11" asChild>
            <Link to={signedIn ? '/' : '/login'}>{signedIn ? t('auth.openApp') : t('auth.goSignIn')}</Link>
          </Button>
        </CardContent>
      </Card>
    </Shell>
  );
}
