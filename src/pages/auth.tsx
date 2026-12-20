import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShoppingBag, Mail, Lock, User, Eye, EyeOff, ArrowRight } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/auth-context';
import { useI18n } from '@/i18n/i18n-context';

function isAuthErrorCode(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && (error as { code?: unknown }).code === code;
}

function isNetworkError(error: unknown): boolean {
  return error instanceof Error && /failed to fetch|network|load failed/i.test(error.message);
}

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [needsConfirmation, setNeedsConfirmation] = useState(false);
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const { login, resendConfirmation } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError(t('auth.fillAll'));
      return;
    }
    setIsLoading(true);
    setError('');
    setNeedsConfirmation(false);
    setResendState('idle');
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      if (isAuthErrorCode(err, 'email_not_confirmed')) {
        setNeedsConfirmation(true);
        setError(t('auth.emailNotConfirmed'));
      } else if (isNetworkError(err)) {
        setError(t('auth.network'));
      } else {
        setError(t('auth.invalidCredentials'));
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleResend = async () => {
    setResendState('sending');
    try {
      await resendConfirmation(email);
      setResendState('sent');
    } catch {
      setResendState('idle');
      setError(t('auth.resendFailed'));
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/30 p-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-6">
          <div className="rounded-3xl bg-tile-peach overflow-hidden aspect-[16/9] mb-5 relative">
            <div className="absolute inset-0 animate-bob">
              <img
                src="/illustrations/auth-cart.png"
                alt={t('auth.heroAlt')}
                width={1408}
                height={768}
                className="w-full h-full object-cover scale-110"
              />
            </div>
          </div>
          <h1 className="text-3xl">{t('brand.name')}</h1>
          <p className="text-sm text-muted-foreground mt-1">{t('brand.region')}</p>
        </div>

        <Card>
          <CardHeader className="text-center pb-2">
            <CardTitle className="text-xl">{t('auth.welcomeBack')}</CardTitle>
            <CardDescription>{t('auth.signInPrompt')}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div role="alert" className="p-3 rounded-lg bg-accent/10 border border-accent/30 text-sm text-accent space-y-2">
                  <p>{error}</p>
                  {needsConfirmation && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-11"
                      disabled={resendState !== 'idle'}
                      onClick={() => void handleResend()}
                    >
                      {resendState === 'sending'
                        ? t('auth.sending')
                        : resendState === 'sent'
                          ? t('auth.emailSent')
                          : t('auth.resend')}
                    </Button>
                  )}
                </div>
              )}
              <div>
                <label htmlFor="login-email" className="text-sm font-medium mb-1.5 block">{t('auth.email')}</label>
                <div className="relative">
                  <Mail className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
                  <Input
                    id="login-email"
                    type="email"
                    dir="ltr"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="ps-9 text-start"
                    autoComplete="email"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="login-password" className="text-sm font-medium mb-1.5 block">{t('auth.password')}</label>
                <div className="relative">
                  <Lock className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
                  <Input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="ps-9 pe-11 text-start"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                    className="absolute end-0 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center text-muted-foreground hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                  </button>
                </div>
              </div>
              <div className="flex justify-end">
                <Link to="/forgot-password" className="inline-flex items-center min-h-11 text-sm text-primary-600 hover:underline">
                  {t('auth.forgotLink')}
                </Link>
              </div>
              <Button type="submit" className="w-full" disabled={isLoading}>
                {isLoading ? t('auth.signingIn') : t('auth.signIn')}
                {!isLoading && <ArrowRight className="w-4 h-4 ms-2 rtl:-scale-x-100" aria-hidden="true" />}
              </Button>
            </form>
            <div className="mt-4 text-center text-sm">
              {t('auth.noAccount')}{' '}
              <Link to="/register" className="text-primary-600 font-medium hover:underline">
                {t('auth.signUp')}
              </Link>
            </div>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-muted-foreground mt-6">{t('auth.approvalNotice')}</p>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const { register } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName || !email || !password || !confirmPassword) {
      setError(t('auth.fillAll'));
      return;
    }
    if (password !== confirmPassword) {
      setError(t('auth.passwordMismatch'));
      return;
    }
    if (password.length < 8) {
      setError(t('auth.passwordTooShort'));
      return;
    }
    setIsLoading(true);
    setError('');
    try {
      const { needsEmailConfirmation } = await register(email, password, displayName);
      // Access is granted only after email confirmation and administrator approval.
      if (needsEmailConfirmation) setSubmitted(true);
      else navigate('/');
    } catch (err) {
      setError(isNetworkError(err) ? t('auth.network') : t('auth.registerFailed'));
    } finally {
      setIsLoading(false);
    }
  };

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-muted/30 p-4">
        <Card className="w-full max-w-sm">
          <CardHeader className="text-center pb-2">
            <div className="w-12 h-12 rounded-full bg-primary-100 flex items-center justify-center mx-auto mb-2">
              <Mail className="w-6 h-6 text-primary-700" aria-hidden="true" />
            </div>
            <CardTitle className="text-xl">{t('auth.checkEmail')}</CardTitle>
            <CardDescription>
              {t('auth.confirmationSentTo')} <strong dir="ltr">{email}</strong>
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-center">
            <p className="text-sm text-muted-foreground">{t('auth.afterConfirm')}</p>
            <Button variant="outline" className="w-full min-h-11" asChild>
              <Link to="/login">{t('auth.backToSignIn')}</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/30 p-4">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary-600 text-white mb-4">
            <ShoppingBag className="w-7 h-7" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold">{t('brand.name')}</h1>
          <p className="text-sm text-muted-foreground mt-1">{t('auth.createSubtitle')}</p>
        </div>

        <Card>
          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div role="alert" className="p-3 rounded-lg bg-accent/10 border border-accent/30 text-sm text-accent">
                  {error}
                </div>
              )}
              <div>
                <label htmlFor="register-name" className="text-sm font-medium mb-1.5 block">{t('auth.fullName')}</label>
                <div className="relative">
                  <User className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
                  <Input
                    id="register-name"
                    placeholder="Ahmed Al-Sabah"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="ps-9"
                    autoComplete="name"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="register-email" className="text-sm font-medium mb-1.5 block">{t('auth.email')}</label>
                <div className="relative">
                  <Mail className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
                  <Input
                    id="register-email"
                    type="email"
                    dir="ltr"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="ps-9 text-start"
                    autoComplete="email"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="register-password" className="text-sm font-medium mb-1.5 block">{t('auth.password')}</label>
                <div className="relative">
                  <Lock className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
                  <Input
                    id="register-password"
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    placeholder={t('auth.passwordMinPlaceholder')}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="ps-9 pe-11 text-start"
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                    className="absolute end-0 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center text-muted-foreground hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                  </button>
                </div>
              </div>
              <div>
                <label htmlFor="register-confirm" className="text-sm font-medium mb-1.5 block">{t('auth.confirmPassword')}</label>
                <div className="relative">
                  <Lock className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
                  <Input
                    id="register-confirm"
                    type="password"
                    dir="ltr"
                    placeholder="••••••••"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="ps-9 text-start"
                    autoComplete="new-password"
                  />
                </div>
              </div>
              <Button type="submit" className="w-full" disabled={isLoading}>
                {isLoading ? t('auth.creating') : t('auth.createAccount')}
              </Button>
            </form>
            <div className="mt-4 text-center text-sm">
              {t('auth.haveAccount')}{' '}
              <Link to="/login" className="text-primary-600 font-medium hover:underline">
                {t('auth.signInLink')}
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const { requestPasswordReset } = useAuth();
  const { t } = useI18n();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');
    try {
      await requestPasswordReset(email.trim());
      // Same message whether or not the address has an account, so this form cannot be used to probe for accounts.
      setSent(true);
    } catch (err) {
      setError(isNetworkError(err) ? t('auth.network') : t('auth.resetSendFailed'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/30 p-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary-600 text-white mb-4">
            <ShoppingBag className="w-7 h-7" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold">{t('brand.name')}</h1>
        </div>

        <Card>
          <CardHeader className="text-center pb-2">
            <CardTitle className="text-xl">{t('auth.resetTitle')}</CardTitle>
            <CardDescription>{sent ? t('auth.resetCheckEmail') : t('auth.resetPrompt')}</CardDescription>
          </CardHeader>
          <CardContent>
            {sent ? (
              <div className="text-center space-y-4">
                <div className="w-12 h-12 rounded-full bg-primary-100 flex items-center justify-center mx-auto">
                  <Mail className="w-6 h-6 text-primary-700" aria-hidden="true" />
                </div>
                <p className="text-sm text-muted-foreground">
                  {t('auth.resetSentPrefix')} <strong dir="ltr">{email}</strong>{' '}
                  {t('auth.resetSentSuffix')}
                </p>
                <Button variant="outline" className="w-full min-h-11" asChild>
                  <Link to="/login">{t('auth.backToSignIn')}</Link>
                </Button>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                {error && (
                  <div role="alert" className="p-3 rounded-lg bg-accent/10 border border-accent/30 text-sm text-accent">
                    {error}
                  </div>
                )}
                <div>
                  <label htmlFor="forgot-email" className="text-sm font-medium mb-1.5 block">{t('auth.email')}</label>
                  <div className="relative">
                    <Mail className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
                    <Input
                      id="forgot-email"
                      type="email"
                      dir="ltr"
                      autoComplete="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="ps-9 text-start"
                      required
                    />
                  </div>
                </div>
                <Button type="submit" className="w-full min-h-11" disabled={isLoading}>
                  {isLoading ? t('auth.sending') : t('auth.sendReset')}
                </Button>
                <div className="text-center">
                  <Link to="/login" className="inline-flex items-center min-h-11 text-sm text-primary-600 hover:underline">
                    {t('auth.backToSignIn')}
                  </Link>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
