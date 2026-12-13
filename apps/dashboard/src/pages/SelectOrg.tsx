import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getApiErrorMessage } from '../lib/api';
import { useAuthStore } from '../store/authStore';
import { Button } from '@boardly/ui/button';
import { Input } from '@boardly/ui/input';
import { Label } from '@boardly/ui/label';
import { AlertCircle, ArrowLeft, Building2, LayoutDashboard, Loader2 } from 'lucide-react';

/**
 * Recovery screen for authenticated users whose account currently has zero
 * active organization memberships (e.g. removed from their only workspace).
 * Uses the ephemeral `pendingOnboarding` token in memory to provision a new
 * organization via `POST /v1/auth/recover-org`.
 */
export function SelectOrg() {
  const [organizationName, setOrganizationName] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const pendingOnboarding = useAuthStore((s) => s.pendingOnboarding);
  const setPendingOnboarding = useAuthStore((s) => s.setPendingOnboarding);
  const completeOrgRecovery = useAuthStore((s) => s.completeOrgRecovery);

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/', { replace: true });
      return;
    }
    if (!pendingOnboarding) {
      navigate('/login', { replace: true });
    }
  }, [isAuthenticated, pendingOnboarding, navigate]);

  if (!pendingOnboarding) {
    return null;
  }

  const trimmedName = organizationName.trim();
  const canSubmit = trimmedName.length >= 2 && !isSubmitting;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setError('');
    setIsSubmitting(true);
    try {
      await completeOrgRecovery(trimmedName);
      navigate('/', { replace: true });
    } catch (err: unknown) {
      setError(
        getApiErrorMessage(err, 'Unable to create organization. Please try again or sign in again.')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBackToLogin = () => {
    setPendingOnboarding(null);
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4 sm:p-6">
      <div className="w-full max-w-md space-y-6 rounded-xl border border-border bg-card p-6 sm:p-8 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-primary text-primary-foreground flex items-center justify-center">
            <LayoutDashboard className="w-5 h-5" />
          </div>
          <span className="text-lg font-bold tracking-tight text-foreground">Boardly</span>
        </div>

        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-primary bg-primary/10 px-2.5 py-1 rounded-full">
            <Building2 className="w-3.5 h-3.5" />
            <span>Organization Setup</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Create an organization
          </h1>
          <p className="text-sm text-muted-foreground">
            Your account (
            <span className="font-medium text-foreground">{pendingOnboarding.email}</span>) does not
            currently belong to an active organization. Create one to get back into your workspace.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 flex items-start gap-2.5 text-sm text-destructive"
          >
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="recovery-org-name">Organization name</Label>
            <Input
              id="recovery-org-name"
              name="organizationName"
              type="text"
              placeholder="Acme Engineering"
              value={organizationName}
              onChange={(e) => setOrganizationName(e.target.value)}
              minLength={2}
              maxLength={120}
              required
              autoFocus
              disabled={isSubmitting}
              className="h-10"
            />
            <p className="text-xs text-muted-foreground">
              You will become the Organization Owner and can invite teammates afterward.
            </p>
          </div>

          <Button type="submit" disabled={!canSubmit} className="w-full h-10 font-medium">
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Creating organization…
              </>
            ) : (
              'Create organization & continue'
            )}
          </Button>
        </form>

        <div className="pt-2 border-t border-border">
          <button
            type="button"
            onClick={handleBackToLogin}
            disabled={isSubmitting}
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors min-h-[36px]"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to sign in
          </button>
        </div>
      </div>
    </div>
  );
}
