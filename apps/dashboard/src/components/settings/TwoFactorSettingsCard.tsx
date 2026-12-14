import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, getApiErrorMessage } from '../../lib/api';
import { useAuthStore } from '../../store/authStore';
import { useDialogClose } from '../../hooks/useDialogClose';
import { QueryError } from '../common/QueryError';
import { QrCodeSvg } from './QrCodeSvg';
import { Button } from '@boardly/ui/button';
import { Input } from '@boardly/ui/input';
import { Label } from '@boardly/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@boardly/ui/dialog';
import {
  Check,
  Copy,
  Download,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';

interface TwoFactorStatus {
  enabled: boolean;
  remainingRecoveryCodes: number;
}

interface SetupPayload {
  secret: string;
  otpauthUri: string;
}

interface TwoFactorSettingsCardProps {
  hasPassword: boolean;
}

export function TwoFactorSettingsCard({ hasPassword }: TwoFactorSettingsCardProps) {
  const queryClient = useQueryClient();
  const checkAuth = useAuthStore((s) => s.checkAuth);

  const [setupData, setSetupData] = useState<SetupPayload | null>(null);
  const [setupCode, setSetupCode] = useState('');
  const [setupOpen, setSetupOpen] = useState(false);
  const [recoveryCodesModal, setRecoveryCodesModal] = useState<string[] | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [copiedCodes, setCopiedCodes] = useState(false);

  const [actionMode, setActionMode] = useState<'regenerate' | 'disable' | null>(null);
  const [actionPassword, setActionPassword] = useState('');
  const [actionCode, setActionCode] = useState('');

  const {
    data: status,
    isLoading,
    isError,
    refetch,
  } = useQuery<TwoFactorStatus>({
    queryKey: ['auth', '2fa', 'status'],
    queryFn: async () => (await api.get('/auth/2fa/status')).data,
  });

  const setupDialog = useDialogClose({
    isOpen: setupOpen,
    onClose: () => {
      setSetupOpen(false);
      setSetupCode('');
    },
  });

  const codesDialog = useDialogClose({
    isOpen: recoveryCodesModal !== null,
    onClose: () => {
      setRecoveryCodesModal(null);
      setCopiedCodes(false);
    },
  });

  const actionDialog = useDialogClose({
    isOpen: actionMode !== null,
    onClose: () => {
      setActionMode(null);
      setActionPassword('');
      setActionCode('');
    },
  });

  const refreshStatus = async () => {
    await queryClient.invalidateQueries({ queryKey: ['auth', '2fa', 'status'] });
    await queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
    await checkAuth();
  };

  const beginSetupMutation = useMutation({
    mutationFn: async () => (await api.post<SetupPayload>('/auth/2fa/setup')).data,
    onSuccess: (data) => {
      setSetupData(data);
      setSetupCode('');
      setSetupOpen(true);
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Unable to initialize two-factor setup'));
    },
  });

  const enableMutation = useMutation({
    mutationFn: async (code: string) =>
      (await api.post<{ enabled: boolean; recoveryCodes: string[] }>('/auth/2fa/enable', { code }))
        .data,
    onSuccess: async (data) => {
      setSetupOpen(false);
      setSetupData(null);
      setSetupCode('');
      setRecoveryCodesModal(data.recoveryCodes);
      toast.success('Two-factor authentication enabled');
      await refreshStatus();
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Invalid authenticator code'));
    },
  });

  const regenerateMutation = useMutation({
    mutationFn: async (payload: { password?: string; code: string }) =>
      (await api.post<{ recoveryCodes: string[] }>('/auth/2fa/recovery-codes', payload)).data,
    onSuccess: async (data) => {
      setActionMode(null);
      setActionPassword('');
      setActionCode('');
      setRecoveryCodesModal(data.recoveryCodes);
      toast.success('Generated 8 fresh backup recovery codes');
      await refreshStatus();
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to regenerate backup codes'));
    },
  });

  const disableMutation = useMutation({
    mutationFn: async (payload: { password?: string; code: string }) =>
      (await api.post<{ enabled: boolean }>('/auth/2fa/disable', payload)).data,
    onSuccess: async () => {
      setActionMode(null);
      setActionPassword('');
      setActionCode('');
      toast.success('Two-factor authentication disabled');
      await refreshStatus();
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Unable to disable two-factor authentication'));
    },
  });

  const handleCopyText = async (text: string, onCopied: () => void) => {
    try {
      await navigator.clipboard.writeText(text);
      onCopied();
    } catch {
      toast.error('Clipboard permission denied — please copy manually');
    }
  };

  const handleDownloadCodes = (codes: string[]) => {
    const content = `Boardly Backup Recovery Codes\nKeep each code in a safe place (single-use).\n\n${codes.join('\n')}\n`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'boardly-recovery-codes.txt';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleActionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      ...(hasPassword ? { password: actionPassword } : {}),
      code: actionCode.trim(),
    };
    if (actionMode === 'regenerate') {
      regenerateMutation.mutate(payload);
    } else if (actionMode === 'disable') {
      disableMutation.mutate(payload);
    }
  };

  const isActionPending = regenerateMutation.isPending || disableMutation.isPending;

  return (
    <div className="p-6 rounded-2xl border border-border bg-card/60 backdrop-blur-sm space-y-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-primary" />
          <h3 className="text-sm font-bold text-foreground uppercase tracking-wider">
            Two-Factor Authentication (2FA)
          </h3>
        </div>
        {status && (
          <span
            className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
              status.enabled
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                : 'bg-muted text-muted-foreground border-border'
            }`}
          >
            {status.enabled ? 'Enabled' : 'Not enabled'}
          </span>
        )}
      </div>

      {isError ? (
        <QueryError message="Failed to load two-factor status" onRetry={refetch} />
      ) : isLoading ? (
        <div className="h-14 rounded-xl bg-muted/40 animate-pulse" />
      ) : status?.enabled ? (
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground leading-relaxed">
            Authenticator-app MFA is protecting your account. You have{' '}
            <span className="font-semibold text-foreground">
              {status.remainingRecoveryCodes} backup recovery{' '}
              {status.remainingRecoveryCodes === 1 ? 'code' : 'codes'}
            </span>{' '}
            remaining.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setActionMode('regenerate')}
              className="h-9 text-xs gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Regenerate Backup Codes
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => setActionMode('disable')}
              className="h-9 text-xs gap-1.5 cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              Disable 2FA
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground leading-relaxed">
            Require a 6-digit code from an authenticator app (1Password, Google Authenticator, or
            Authy) whenever signing in with your password.
          </p>
          <Button
            type="button"
            size="sm"
            onClick={() => beginSetupMutation.mutate()}
            disabled={beginSetupMutation.isPending}
            className="h-9 text-xs font-semibold gap-1.5 cursor-pointer"
          >
            {beginSetupMutation.isPending ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Generating secret...
              </>
            ) : (
              <>
                <KeyRound className="w-3.5 h-3.5" />
                Enable Two-Factor Auth
              </>
            )}
          </Button>
        </div>
      )}

      {/* Setup Wizard Dialog */}
      <Dialog open={setupOpen} onOpenChange={setupDialog.handleOpenChange}>
        <DialogContent className="w-full max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Set up authenticator app</DialogTitle>
            <DialogDescription>
              Scan the QR code below or enter the setup key manually, then confirm with a 6-digit
              code.
            </DialogDescription>
          </DialogHeader>

          {setupData && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (setupCode.trim().length >= 6 && !enableMutation.isPending) {
                  enableMutation.mutate(setupCode.trim());
                }
              }}
              className="space-y-4 pt-1"
            >
              <div className="flex flex-col items-center gap-3 p-4 rounded-xl bg-muted/30 border border-border">
                <QrCodeSvg value={setupData.otpauthUri} />
                <div className="w-full space-y-1">
                  <span className="text-[11px] font-medium text-muted-foreground block text-center">
                    Manual setup key
                  </span>
                  <div className="flex items-center gap-1.5">
                    <code className="flex-1 text-xs font-mono bg-background border border-border rounded-md px-2.5 py-1.5 break-all text-center">
                      {setupData.secret}
                    </code>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label="Copy setup key"
                      onClick={() =>
                        handleCopyText(setupData.secret, () => {
                          setCopiedSecret(true);
                          setTimeout(() => setCopiedSecret(false), 2000);
                        })
                      }
                      className="h-8 px-2.5 shrink-0"
                    >
                      {copiedSecret ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </Button>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="setup-totp-code" className="text-xs font-semibold">
                  Verification code
                </Label>
                <Input
                  id="setup-totp-code"
                  type="text"
                  inputMode="numeric"
                  placeholder="123456"
                  value={setupCode}
                  onChange={(e) => setSetupCode(e.target.value)}
                  maxLength={12}
                  autoFocus
                  required
                  className="h-10 font-mono text-center tracking-widest"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <Button type="button" variant="outline" onClick={setupDialog.requestClose}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={setupCode.replace(/\s+/g, '').length !== 6 || enableMutation.isPending}
                >
                  {enableMutation.isPending ? 'Verifying...' : 'Verify & Enable'}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* One-Time Recovery Codes Dialog */}
      <Dialog open={recoveryCodesModal !== null} onOpenChange={codesDialog.handleOpenChange}>
        <DialogContent className="w-full max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Save your backup recovery codes</DialogTitle>
            <DialogDescription>
              Each code can be used once if you lose your authenticator device. These codes will not
              be shown again.
            </DialogDescription>
          </DialogHeader>

          {recoveryCodesModal && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2 p-3.5 rounded-xl bg-muted/40 border border-border font-mono text-xs">
                {recoveryCodesModal.map((c) => (
                  <div
                    key={c}
                    className="px-2.5 py-1.5 rounded bg-background border border-border/70 text-center font-semibold tracking-wider"
                  >
                    {c}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    handleCopyText(recoveryCodesModal.join('\n'), () => {
                      setCopiedCodes(true);
                      setTimeout(() => setCopiedCodes(false), 2000);
                    })
                  }
                  className="flex-1 h-9 text-xs gap-1.5"
                >
                  {copiedCodes ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy codes
                    </>
                  )}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleDownloadCodes(recoveryCodesModal)}
                  className="flex-1 h-9 text-xs gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download .txt
                </Button>
              </div>

              <Button type="button" onClick={codesDialog.requestClose} className="w-full">
                I&apos;ve saved these codes
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Regenerate / Disable Verification Dialog */}
      <Dialog open={actionMode !== null} onOpenChange={actionDialog.handleOpenChange}>
        <DialogContent className="w-full max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {actionMode === 'disable'
                ? 'Disable two-factor authentication'
                : 'Regenerate backup recovery codes'}
            </DialogTitle>
            <DialogDescription>
              {actionMode === 'disable'
                ? 'Confirm with your password and a valid authenticator or recovery code to disable 2FA.'
                : 'Generating new backup codes invalidates any unused previous recovery codes.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleActionSubmit} className="space-y-4">
            {hasPassword && (
              <div className="space-y-1.5">
                <Label htmlFor="2fa-action-password" className="text-xs font-semibold">
                  Current password
                </Label>
                <Input
                  id="2fa-action-password"
                  type="password"
                  value={actionPassword}
                  onChange={(e) => setActionPassword(e.target.value)}
                  required
                  disabled={isActionPending}
                />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="2fa-action-code" className="text-xs font-semibold">
                {actionMode === 'disable'
                  ? 'Authenticator or backup code'
                  : '6-digit authenticator code'}
              </Label>
              <Input
                id="2fa-action-code"
                type="text"
                value={actionCode}
                onChange={(e) => setActionCode(e.target.value)}
                placeholder={actionMode === 'disable' ? '123456 or XXXX-XXXX' : '123456'}
                required
                disabled={isActionPending}
                className="font-mono tracking-wider"
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={actionDialog.requestClose}
                disabled={isActionPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant={actionMode === 'disable' ? 'destructive' : 'default'}
                disabled={!actionCode.trim() || (hasPassword && !actionPassword) || isActionPending}
              >
                {isActionPending
                  ? 'Confirming...'
                  : actionMode === 'disable'
                    ? 'Disable 2FA'
                    : 'Generate New Codes'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
