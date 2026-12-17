"use client";

import { forwardRef, type ComponentProps, type CSSProperties } from "react";
import {
  CircleAlert,
  CircleCheck,
  CircleX,
  Info,
  type LucideIcon,
  type LucideProps,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import styles from "./icon-system.module.css";

export type IconSize = "xs" | "sm" | "md" | "lg" | "xl";
export type IconStroke = "default" | "compact" | "emphasis";
export type IconTone = "default" | "foreground" | "primary" | "destructive" | "inherit";

const strokeTokens: Record<IconStroke, number> = {
  default: 1.75,
  compact: 1.75,
  emphasis: 2,
};

type AppIconProps = Omit<LucideProps, "size" | "strokeWidth"> & {
  icon: LucideIcon;
  size?: IconSize | number;
  strokeWidth?: IconStroke | number;
  tone?: IconTone;
  active?: boolean;
  disabled?: boolean;
};

export const AppIcon = forwardRef<SVGSVGElement, AppIconProps>(function AppIcon(
  {
    icon: Icon,
    size = "sm",
    strokeWidth = "default",
    tone = "default",
    active = false,
    disabled = false,
    className,
    style,
    ...props
  },
  ref,
) {
  const dimensions = typeof size === "number" ? `${size}px` : `var(--icon-size-${size})`;
  const strokeValue = typeof strokeWidth === "number" ? strokeWidth : strokeTokens[strokeWidth];
  const sizeClass = typeof size === "number" ? styles.sizeCustom : styles[`size${size[0].toUpperCase()}${size.slice(1)}`];
  const iconStyle: CSSProperties = {
    width: dimensions,
    height: dimensions,
    strokeWidth: typeof strokeWidth === "number" ? strokeWidth : `var(--icon-stroke-${strokeWidth})`,
    ...style,
  };

  return (
    <Icon
      ref={ref}
      size={typeof size === "number" ? size : 16}
      strokeWidth={strokeValue}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn(
        styles.appIcon,
        sizeClass,
        styles[`tone${tone[0].toUpperCase()}${tone.slice(1)}`],
        active && styles.active,
        disabled && styles.disabled,
        className,
      )}
      style={iconStyle}
      aria-hidden={props["aria-label"] ? undefined : true}
      {...props}
    />
  );
});
AppIcon.displayName = "AppIcon";

type IconButtonVariant = "default" | "ghost" | "outline" | "destructive";
type IconButtonProps = Omit<ComponentProps<typeof Button>, "children" | "size" | "variant" | "aria-label"> & {
  icon: LucideIcon;
  label: string;
  tooltip?: string;
  variant?: IconButtonVariant;
  iconSize?: IconSize;
  iconTone?: IconTone;
  active?: boolean;
};

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  {
    icon,
    label,
    tooltip,
    variant = "ghost",
    iconSize = "sm",
    iconTone = "inherit",
    active = false,
    disabled = false,
    className,
    title,
    ...props
  },
  ref,
) {
  return (
    <Button
      ref={ref}
      type="button"
      variant={variant}
      size="icon"
      className={cn(styles.iconButton, className)}
      aria-label={label}
      title={tooltip ?? title ?? label}
      disabled={disabled}
      {...props}
    >
      <AppIcon icon={icon} size={iconSize} tone={iconTone} active={active} />
    </Button>
  );
});
IconButton.displayName = "IconButton";

type NavigationIconProps = {
  icon: LucideIcon;
  active?: boolean;
  disabled?: boolean;
  className?: string;
  size?: "md" | "lg";
  "aria-label"?: string;
};

export function NavigationIcon({ icon, active = false, disabled = false, size = "lg", className, ...props }: NavigationIconProps) {
  return (
    <AppIcon
      icon={icon}
      size={size}
      active={active}
      disabled={disabled}
      className={cn(styles.navigationIcon, className)}
      {...props}
    />
  );
}

export type IconStatus = "success" | "warning" | "error" | "information";

const statusIcons: Record<IconStatus, LucideIcon> = {
  success: CircleCheck,
  warning: CircleAlert,
  error: CircleX,
  information: Info,
};

type StatusIconProps = Omit<AppIconProps, "icon" | "tone" | "active" | "disabled"> & {
  status: IconStatus;
  icon?: LucideIcon;
};

export function StatusIcon({ status, icon, size = "md", className, ...props }: StatusIconProps) {
  return <AppIcon icon={icon ?? statusIcons[status]} size={size} className={cn(styles.statusIcon, styles[`status${status[0].toUpperCase()}${status.slice(1)}`], className)} {...props} />;
}
