import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";

// Small, deliberately un-clever primitives shared by the host and
// participant screens, so the "premium/dynamic" surface treatment
// (glass card, pulse accents, type scale) is defined once instead of
// copy-pasted across five components.

export function Card({
  children,
  className = "",
  ...rest
}: HTMLAttributes<HTMLDivElement> & { children: ReactNode; className?: string }) {
  return (
    <div
      {...rest}
      className={`bg-surface/90 backdrop-blur-sm border border-border-subtle rounded-3xl shadow-[0_1px_0_0_rgba(255,255,255,0.04)_inset,0_20px_60px_-30px_rgba(124,92,255,0.35)] ${className}`}
    >
      {children}
    </div>
  );
}

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-signal text-white hover:brightness-110 disabled:hover:brightness-100 shadow-[0_8px_24px_-8px_rgba(124,92,255,0.65)]",
  secondary: "bg-surface-2 text-ink-fg border border-border-subtle hover:border-signal/60",
  ghost: "border border-border-subtle text-ink-fg-muted hover:text-ink-fg hover:border-ink-fg-muted",
  danger: "border border-alert/50 text-alert hover:bg-alert-soft",
};

export function Button({
  variant = "primary",
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return (
    <button
      {...props}
      className={`font-display font-semibold tracking-wide text-sm rounded-full px-5 py-2.5 transition-all duration-150 disabled:opacity-35 disabled:cursor-not-allowed disabled:shadow-none ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

type BadgeVariant = "signal" | "live" | "muted" | "alert";

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  signal: "bg-signal-soft text-signal",
  live: "bg-live-soft text-live",
  muted: "bg-surface-2 text-ink-fg-muted",
  alert: "bg-alert-soft text-alert",
};

export function Badge({ variant = "muted", children }: { variant?: BadgeVariant; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full ${BADGE_CLASSES[variant]}`}>
      {children}
    </span>
  );
}

// The signature pulse-ring dot from globals.css, with an accessible
// label so "live" status is never conveyed by color/motion alone.
export function LiveDot({ label, tone = "live" }: { label: string; tone?: "live" | "signal" }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className={tone === "live" ? "pulse-dot" : "pulse-dot pulse-dot--signal"} aria-hidden="true" />
      <span className="text-xs font-medium text-ink-fg-muted">{label}</span>
    </span>
  );
}
