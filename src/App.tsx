import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ShoppingBag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AuthProvider, useAuth } from '@/contexts/auth-context';
import { I18nProvider, useI18n } from '@/i18n/i18n-context';
import { MainLayout } from '@/components/layout/main-layout';
import { DashboardPage } from '@/pages/dashboard';
import { CataloguePage } from '@/pages/catalogue';
import { CatalogueComparePage } from '@/pages/catalogue-compare';
import { ShoppingListsPage, ShoppingListDetailPage, CreateListPage } from '@/pages/shopping-lists';
import { ShopperModePage } from '@/pages/shopper-mode';
import { AdminPage } from '@/pages/admin';
import { AdminSourcesPage } from '@/pages/admin-sources';
import { NotificationsPage } from '@/pages/notifications';
import { ProfilePage } from '@/pages/profile';
import { SharedWithMePage, HistoryPage } from '@/pages/shared-history';
import { LoginPage, RegisterPage, ForgotPasswordPage } from '@/pages/auth';
import { ResetPasswordPage, AuthCallbackPage } from '@/pages/auth-links';
import { AdminUsersPage } from '@/pages/admin-users';

function AccessStatusScreen({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { logout } = useAuth();
  const { t } = useI18n();
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="max-w-sm text-center space-y-4">
        <p className="text-sm text-muted-foreground" role={onRetry ? 'alert' : 'status'}>{message}</p>
        <div className="flex flex-col gap-2">
          {onRetry && (
            <Button className="min-h-11" onClick={onRetry}>
              {t('common.tryAgain')}
            </Button>
          )}
          <Button variant="ghost" className="min-h-11" onClick={() => void logout()}>
            {t('profile.signOut')}
          </Button>
        </div>

      </div>
    </div>
  );
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { isAdmin } = useAuth();
  if (!isAdmin) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { access, isLoading, retryAccess } = useAuth();
  const { t } = useI18n();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-primary-600 flex items-center justify-center text-white animate-pulse">
            <ShoppingBag className="w-5 h-5" aria-hidden="true" />
          </div>
          <p className="text-sm text-muted-foreground" role="status">{t('common.loading')}</p>
        </div>
      </div>
    );
  }
  
  if (access === 'anonymous') {
    return <Navigate to="/login" replace />;
  }
  if (access === 'error') {
    return (
      <AccessStatusScreen
        message={t('access.error')}
        onRetry={() => void retryAccess()}
      />
    );
  }
  if (access === 'unconfirmed') {
    return <AccessStatusScreen message={t('access.unconfirmed')} />;
  }
  if (access === 'pending') {
    return <AccessStatusScreen message={t('access.pending')} />;
  }
  if (access === 'rejected') {
    return <AccessStatusScreen message={t('access.rejected')} />;
  }
  if (access === 'inactive') {
    return <AccessStatusScreen message={t('access.inactive')} />;
  }

  return <>{children}</>;
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const { t } = useI18n();
  
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-11 h-11 rounded-xl bg-primary-600 flex items-center justify-center text-white animate-pulse">
          <ShoppingBag className="w-5 h-5" aria-label={t('common.loading')} />
        </div>
      </div>
    );
  }
  
  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }
  
  return <>{children}</>;
}

function AppRoutes() {
  return (
    <Routes>
      {/* Public Auth Routes */}
      <Route path="/login" element={<PublicRoute><LoginPage /></PublicRoute>} />
      <Route path="/register" element={<PublicRoute><RegisterPage /></PublicRoute>} />
      <Route path="/forgot-password" element={<PublicRoute><ForgotPasswordPage /></PublicRoute>} />

      {/* Email links: reachable signed in or out, so they sit outside PublicRoute */}
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/auth/callback" element={<AuthCallbackPage />} />

      {/* Protected Routes with Layout */}
      <Route element={<ProtectedRoute><MainLayout /></ProtectedRoute>}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/catalogue" element={<CataloguePage />} />
        <Route path="/catalogue/compare/:key" element={<CatalogueComparePage />} />
        <Route path="/lists" element={<ShoppingListsPage />} />
        <Route path="/lists/new" element={<CreateListPage />} />
        <Route path="/lists/:id" element={<ShoppingListDetailPage />} />
        <Route path="/shared" element={<SharedWithMePage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/admin" element={<AdminRoute><AdminPage /></AdminRoute>} />
        <Route path="/admin/sources" element={<AdminRoute><AdminSourcesPage /></AdminRoute>} />
        <Route path="/admin/users" element={<AdminRoute><AdminUsersPage /></AdminRoute>} />
      </Route>

      {/* Shopper Mode - Full screen, separate layout */}
      <Route
        path="/shopper/:id"
        element={
          <ProtectedRoute>
            <ShopperModePage />
          </ProtectedRoute>
        }
      />

      {/* Catch all */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <BrowserRouter>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </BrowserRouter>
    </I18nProvider>
  );
}
