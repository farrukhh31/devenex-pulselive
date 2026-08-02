import { useId, useState } from "react";
import { validateDisplayName, validateJoinCode } from "@/lib/validation/join-validation";
import { Button, Card } from "@/components/ui";

interface JoinSessionProps {
  onJoin: (joinCode: string, displayName?: string) => void;
  // server-side error (invalid code, session ended, etc). Distinct from
  // the local validation errors this component checks before calling onJoin.
  error?: string;
  isJoining?: boolean;
  // When set, the code is fixed (came from the URL) and shown as a
  // static chip instead of an editable field — used by
  // app/session/[code]/page.tsx, which already has the code before
  // this component ever renders.
  fixedCode?: string;
}

const inputClass =
  "bg-ink-raised border border-border-subtle rounded-xl px-3.5 py-2.5 text-sm text-ink-fg placeholder:text-ink-fg-muted/70 focus:outline-none focus:ring-2 focus:ring-signal/60 focus:border-signal/60";

// Pure presentational component — parent owns the actual socket call
// and passes back an error string if the join fails (invalid code,
// session ended, etc). This component only handles *local* validation
// (format checks) so bad input never leaves the browser.
export function JoinSession({ onJoin, error, isJoining, fixedCode }: JoinSessionProps) {
  const formId = useId();
  const [joinCode, setJoinCode] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [localError, setLocalError] = useState<string | undefined>(undefined);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const codeToUse = fixedCode ?? joinCode;
    const codeResult = validateJoinCode(codeToUse);
    if (!codeResult.valid) {
      setLocalError(codeResult.error);
      return;
    }

    const nameResult = validateDisplayName(displayName);
    if (!nameResult.valid) {
      setLocalError(nameResult.error);
      return;
    }

    setLocalError(undefined);
    onJoin(codeResult.normalizedCode!, displayName.trim() || undefined);
  };

  const shownError = localError ?? error;

  return (
    <Card className="p-6 max-w-sm mx-auto">
      <p className="text-xs uppercase tracking-[0.2em] text-ink-fg-muted mb-1">Join a session</p>
      <h1 className="font-display text-lg font-semibold mb-5">
        {fixedCode ? "You're about to join" : "Enter the session code"}
      </h1>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3" noValidate>
        {fixedCode ? (
          <p
            className="font-mono text-center text-2xl font-semibold tracking-[0.3em] text-transparent bg-clip-text bg-gradient-to-r from-signal to-live mb-1"
            aria-label={`Session code ${fixedCode.split("").join(" ")}`}
          >
            {fixedCode}
          </p>
        ) : (
          <>
            <label htmlFor={`${formId}-code`} className="sr-only">
              Session code
            </label>
            <input
              id={`${formId}-code`}
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="7F3K2Q"
              maxLength={8}
              autoFocus
              autoComplete="off"
              aria-invalid={shownError ? true : undefined}
              aria-describedby={shownError ? `${formId}-error` : undefined}
              className={`${inputClass} text-center text-xl tracking-[0.2em] font-medium uppercase font-mono`}
            />
          </>
        )}

        <label htmlFor={`${formId}-name`} className="sr-only">
          Your name (optional)
        </label>
        <input
          id={`${formId}-name`}
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="Your name (optional)"
          maxLength={40}
          autoFocus={!!fixedCode}
          className={inputClass}
        />

        {shownError && (
          <p id={`${formId}-error`} role="alert" className="text-sm text-alert">
            {shownError}
          </p>
        )}

        <Button type="submit" disabled={isJoining || (!fixedCode && joinCode.trim().length === 0)} className="mt-1">
          {isJoining ? "Joining…" : "Join session"}
        </Button>
      </form>
    </Card>
  );
}
