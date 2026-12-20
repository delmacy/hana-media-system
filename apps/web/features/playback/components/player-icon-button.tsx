import type { ButtonHTMLAttributes, ReactNode } from "react";

type PlayerIconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label"> & {
  label: string;
  children: ReactNode;
};

export function PlayerIconButton({ label, title = label, className, children, ...props }: PlayerIconButtonProps) {
  return <button {...props} type="button" className={`hana-player__icon-button${className ? ` ${className}` : ""}`} aria-label={label} title={title}>
    {children}
  </button>;
}
