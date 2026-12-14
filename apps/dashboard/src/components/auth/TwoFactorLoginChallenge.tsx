import { useState } from 'react';
import { Button } from '@boardly/ui/button';
import { Input } from '@boardly/ui/input';
import { Label } from '@boardly/ui/label';
import { ArrowLeft, KeyRound, Loader2, ShieldCheck } from 'lucide-react';

interface TwoFactorLoginChallengeProps {
  email: string;
  isSubmitting: boolean;
  onVerify: (code: string) => Promise<void>;
  onCancel: () => void;
}

/**
 * Second-step MFA verification form shown on /login when primary password sign-in
 * returns 409 MFA_REQUIRED with a scoped `mfaToken`.
 */
export function TwoFactorLoginChallenge({
  email,
  isSubmitting,
  onVerify,
  onCancel,
}: TwoFactorLoginChallengeProps) {
  const [code, setCode] = useState('');
  const [useRecovery, setUseRecovery] = useState(false);

  const trimmed = code.trim();
  const canSubmit =
    (useRecovery ? trimmed.length >= 6 : /^\d{6}$/.test(trimmed.replace(/\s+/g, ''))) &&
    !isSubmitting;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    await onVerify(trimmed);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="p-3.5 rounded-xl bg-primary/5 border border-primary/20 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-primary shrink-0 mt-0.5" />
        <div className="text-xs space-y-1 min-w-0">
          <p className="font-semibold text-foreground">Two-factor verification required</p>
          <p className="text-muted-foreground break-all">
            {useRecovery
              ? `Enter one of your single-use backup recovery codes for ${email}.`
              : `Enter the 6-digit code from your authenticator app for ${email}.`}
          </p>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="mfa-code" className="text-sm font-medium">
          {useRecovery ? 'Backup recovery code' : 'Authenticator code'}
        </Label>
        <Input
          id="mfa-code"
          type="text"
          inputMode={useRecovery ? 'text' : 'numeric'}
          autoComplete="one-time-code"
          placeholder={useRecovery ? 'XXXX-XXXX' : '123456'}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          disabled={isSubmitting}
          autoFocus
          className="h-11 font-mono tracking-widest text-center text-base bg-muted/30"
        />
      </div>

      <Button
        type="submit"
        disabled={!canSubmit}
        className="w-full h-11 text-sm font-semibold cursor-pointer"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            Verifying...
          </>
        ) : (
          'Verify & Sign in'
        )}
      </Button>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
        <button
          type="button"
          onClick={() => {
            setUseRecovery((v) => !v);
            setCode('');
          }}
          disabled={isSubmitting}
          className="inline-flex items-center gap-1.5 text-primary hover:underline min-h-[36px] cursor-pointer"
        >
          <KeyRound className="w-3.5 h-3.5" />
          {useRecovery ? 'Use authenticator app code' : 'Use a backup recovery code'}
        </button>

        <button
          type="button"
          onClick={onCancel}
          disabled={isSubmitting}
          className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground min-h-[36px] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to sign in
        </button>
      </div>
    </form>
  );
}
