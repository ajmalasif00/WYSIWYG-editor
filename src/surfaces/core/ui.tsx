"use client";
import { Check, ChevronDown, ChevronRight, type LucideIcon } from "lucide-react";
import { DropdownMenu, Tooltip } from "radix-ui";
import {
  forwardRef,
  useCallback,
  useState,
  type ComponentProps,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from "react";
import { ariaShortcut, formatShortcut, type AnyCommand } from "@/registry";

/** Name and shortcut after a 500 ms hover, immediately on keyboard focus (DESIGN.md). */
export function Tip({
  label,
  shortcut,
  children,
  side = "top",
}: {
  label: string;
  shortcut?: string;
  children: ReactNode;
  side?: "top" | "bottom";
}) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className="cx-tip" side={side} sideOffset={6} collisionPadding={8}>
          {label}
          {shortcut && <kbd>{formatShortcut(shortcut)}</kbd>}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

type ButtonProps = ComponentPropsWithoutRef<"button"> & {
  icon?: LucideIcon;
  label: string;
  /** Show the label as text. Icon-only is reserved for B, I, U, S, undo, redo. */
  showLabel?: boolean;
  active?: boolean;
  chevron?: boolean;
  shortcut?: string;
  variant?: "solid" | "outline" | "danger";
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    icon: Icon,
    label,
    showLabel = true,
    active,
    chevron,
    shortcut,
    variant,
    className,
    children,
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      className={["cx-btn", variant && `cx-btn-${variant}`, className].filter(Boolean).join(" ")}
      aria-label={showLabel ? undefined : label}
      aria-keyshortcuts={shortcut ? ariaShortcut(shortcut) : undefined}
      data-active={active || undefined}
      data-icon-only={!showLabel && !chevron ? "" : undefined}
      {...rest}
    >
      {Icon && <Icon size={16} strokeWidth={2} aria-hidden />}
      {showLabel && <span className="cx-btn-label">{children ?? label}</span>}
      {chevron && <ChevronDown className="cx-chevron" size={14} aria-hidden />}
    </button>
  );
});

// ---------------------------------------------------------------- Menus

/**
 * A press on a menu's own trigger never counts as "outside" the menu: the trigger toggles the
 * menu itself. Without this, reopening a menu during its close animation failed: the trigger
 * reopened it, then the still-mounted layer saw the same press as outside and closed it again.
 */
type OutsideEvent = Parameters<
  NonNullable<ComponentProps<typeof DropdownMenu.Content>["onInteractOutside"]>
>[0];
function useTriggerGuard(
  forwarded: ((el: HTMLDivElement | null) => void) | undefined,
  onInteractOutside: ((e: OutsideEvent) => void) | undefined,
) {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const ref = useCallback(
    (el: HTMLDivElement | null) => {
      setNode(el);
      forwarded?.(el);
    },
    [forwarded],
  );
  const guard = (e: OutsideEvent) => {
    const target = e.detail.originalEvent.target;
    if (node?.id && target instanceof Element && target.closest(`[aria-controls="${node.id}"]`))
      return e.preventDefault();
    onInteractOutside?.(e);
  };
  return { ref, onInteractOutside: guard };
}

export function MenuContent({
  children,
  label,
  container,
  align = "start",
  side = "bottom",
  className,
  ref: forwarded,
  onInteractOutside,
  ...rest
}: Omit<ComponentProps<typeof DropdownMenu.Content>, "ref"> & {
  label?: string;
  container?: HTMLElement | null;
  /** Callback ref to the menu element (used as a portal container for submenus). */
  ref?: (el: HTMLDivElement | null) => void;
}) {
  const guard = useTriggerGuard(forwarded, onInteractOutside);
  return (
    <DropdownMenu.Portal container={container ?? undefined}>
      <DropdownMenu.Content
        {...guard}
        className={["cx-menu", className].filter(Boolean).join(" ")}
        align={align}
        side={side}
        sideOffset={6}
        collisionPadding={8}
        aria-label={label}
        loop
        {...rest}
      >
        {children}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  );
}

export function MenuRow({
  icon: Icon,
  label,
  hint,
  checked,
  children,
}: {
  icon?: LucideIcon;
  label: string;
  hint?: string;
  checked?: boolean;
  children?: ReactNode;
}) {
  return (
    <>
      {children ?? (Icon ? <Icon size={16} aria-hidden /> : null)}
      <span className="cx-item-label">{label}</span>
      {hint && <span className="cx-item-hint">{hint}</span>}
      {checked && <Check className="cx-item-check" size={16} aria-hidden />}
    </>
  );
}

/** A menu item for a registry command: icon, the command's one name, shortcut right-aligned. */
export function CommandItem({
  cmd,
  active,
  disabled,
  onSelect,
}: {
  cmd: AnyCommand;
  active?: boolean;
  disabled?: boolean;
  onSelect: (e: Event) => void;
}) {
  const danger = cmd.id === "deleteBlock" || cmd.id === "deleteTable";
  return (
    <DropdownMenu.Item
      className="cx-item"
      disabled={disabled}
      onSelect={onSelect}
      data-active={active || undefined}
      data-danger={danger || undefined}
      aria-keyshortcuts={cmd.shortcut ? ariaShortcut(cmd.shortcut) : undefined}
    >
      <MenuRow
        icon={cmd.icon}
        label={cmd.label}
        hint={cmd.shortcut && formatShortcut(cmd.shortcut)}
        checked={active}
      />
    </DropdownMenu.Item>
  );
}

export function SubMenu({
  icon,
  label,
  children,
  container,
}: {
  icon?: LucideIcon;
  label: string;
  children: ReactNode;
  container?: HTMLElement | null;
}) {
  const guard = useTriggerGuard(undefined, undefined);
  return (
    <DropdownMenu.Sub>
      <DropdownMenu.SubTrigger className="cx-item">
        <MenuRow icon={icon} label={label} />
        <ChevronRight size={14} aria-hidden className="cx-item-check" />
      </DropdownMenu.SubTrigger>
      <DropdownMenu.Portal container={container ?? undefined}>
        <DropdownMenu.SubContent
          {...guard}
          className="cx-menu"
          sideOffset={4}
          collisionPadding={8}
          aria-label={label}
          loop
        >
          {children}
        </DropdownMenu.SubContent>
      </DropdownMenu.Portal>
    </DropdownMenu.Sub>
  );
}

export const MenuSeparator = () => <DropdownMenu.Separator className="cx-menu-sep" />;
export const MenuLabel = ({ children }: { children: ReactNode }) => (
  <DropdownMenu.Label className="cx-menu-label">{children}</DropdownMenu.Label>
);
