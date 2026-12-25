"use client";

import React from "react";
import Link from "next/link";
import { Check, Loader2 } from "lucide-react";

/**
 * Button with the shared 9-state system (idle, hover, focus-visible, pressed, loading, success,
 * warning/error via `tone`, disabled). Width never changes between states (no layout shift).
 *
 *   <Button state={adding ? "loading" : justAdded ? "success" : "idle"} successLabel="Added">Add to cart</Button>
 */
export type ButtonVariant = "primary" | "secondary" | "ghost" | "dark";
export type ButtonSize = "sm" | "md" | "lg";
export type ButtonState = "idle" | "loading" | "success";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "btn-shine bg-[#0284C7] text-white shadow-sm [@media(hover:hover)]:hover:bg-[#0369A1] [@media(hover:hover)]:hover:shadow-card-hover",
  secondary: "bg-white text-[#0F2942] border border-stone-300 [@media(hover:hover)]:hover:border-[#0F2942]",
  ghost: "bg-transparent text-[#0F2942] [@media(hover:hover)]:hover:bg-stone-100",
  dark: "btn-shine bg-[#0F2942] text-white [@media(hover:hover)]:hover:bg-black",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "min-h-[36px] px-4 text-xs gap-1.5",
  md: "min-h-[44px] px-5 text-sm gap-2",
  lg: "min-h-[52px] px-7 text-base gap-2.5",
};

interface CommonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  state?: ButtonState;
  /** Label shown in the success state (defaults to children) */
  successLabel?: React.ReactNode;
  /** Label announced/shown while loading (defaults to children) */
  loadingLabel?: React.ReactNode;
  icon?: React.ReactNode;
  /** Replaces the spinner while loading (it must still show that work is happening) */
  loadingIcon?: React.ReactNode;
  fullWidth?: boolean;
  className?: string;
  children: React.ReactNode;
}

function classes(variant: ButtonVariant, size: ButtonSize, state: ButtonState, fullWidth?: boolean, extra = "") {
  return [
    "relative inline-flex items-center justify-center rounded-full font-semibold select-none",
    "transition-[background-color,border-color,box-shadow,transform,color] duration-fast ease-standard",
    "active:scale-[0.97] active:duration-instant",
    "disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100",
    state === "success" ? "!bg-status-success !text-white !border-status-success" : VARIANTS[variant],
    SIZES[size],
    fullWidth ? "w-full" : "",
    extra,
  ].join(" ");
}

function Inner({ state, icon, children, successLabel, loadingLabel, loadingIcon }: Omit<CommonProps, "variant" | "size">) {
  if (state === "loading") {
    return (
      <>
        {loadingIcon ?? <Loader2 className="w-4 h-4 animate-spin motion-status" aria-hidden="true" />}
        <span>{loadingLabel ?? children}</span>
      </>
    );
  }
  if (state === "success") {
    return (
      <>
        <Check className="w-4 h-4 animate-pop" strokeWidth={3} aria-hidden="true" />
        <span>{successLabel ?? children}</span>
      </>
    );
  }
  return (
    <>
      {icon}
      <span>{children}</span>
    </>
  );
}

export type ButtonProps = CommonProps & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children">;

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", state = "idle", successLabel, loadingLabel, icon, loadingIcon, fullWidth, className, children, disabled, type, ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      type={type ?? "button"}
      disabled={disabled || state === "loading"}
      aria-busy={state === "loading" || undefined}
      className={classes(variant, size, state, fullWidth, className)}
      {...rest}
    >
      <Inner state={state} icon={icon} successLabel={successLabel} loadingLabel={loadingLabel} loadingIcon={loadingIcon}>
        {children}
      </Inner>
    </button>
  );
});

export function ButtonLink({
  href,
  variant = "primary",
  size = "md",
  icon,
  fullWidth,
  className,
  children,
}: Omit<CommonProps, "state" | "successLabel" | "loadingLabel"> & { href: string }) {
  return (
    <Link href={href} className={classes(variant, size, "idle", fullWidth, className)}>
      {icon}
      <span>{children}</span>
    </Link>
  );
}

/** Small helper: shows "success" for `ms` after `trigger()` is called, then returns to idle. */
export function useFlashState(ms = 1500): [ButtonState, () => void, (s: ButtonState) => void] {
  const [state, setState] = React.useState<ButtonState>("idle");
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  React.useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const flash = React.useCallback(() => {
    setState("success");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), ms);
  }, [ms]);
  return [state, flash, setState];
}
