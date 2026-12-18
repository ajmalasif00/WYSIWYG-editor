/**
 * Named colour palettes. The document stores the name (output-agnostic);
 * CSS maps each name to a theme token (--compose-text-* / --compose-hl-*).
 */
export const COLOR_NAMES = [
  "gray",
  "red",
  "orange",
  "yellow",
  "green",
  "blue",
  "purple",
  "pink",
] as const;
export type ColorName = (typeof COLOR_NAMES)[number];

export const COLOR_LABELS: Record<ColorName, string> = {
  gray: "Gray",
  red: "Red",
  orange: "Orange",
  yellow: "Yellow",
  green: "Green",
  blue: "Blue",
  purple: "Purple",
  pink: "Pink",
};

export const isColorName = (v: unknown): v is ColorName => COLOR_NAMES.includes(v as ColorName);

export const FONT_SIZES = [12, 14, 16, 18, 20, 24, 30, 36, 48] as const;
export const LINE_SPACINGS = ["1", "1.15", "1.5", "2"] as const;
export type LineSpacing = (typeof LINE_SPACINGS)[number];

export const BULLET_STYLES = ["disc", "circle", "square"] as const;
export const NUMBER_STYLES = [
  "decimal",
  "lower-alpha",
  "upper-alpha",
  "lower-roman",
  "upper-roman",
] as const;
export type ListStyle = (typeof BULLET_STYLES)[number] | (typeof NUMBER_STYLES)[number];

export const CALLOUT_VARIANTS = ["info", "success", "warning", "danger"] as const;
export type CalloutVariant = (typeof CALLOUT_VARIANTS)[number];
export const CALLOUT_ICONS: Record<CalloutVariant, string> = {
  info: "💡",
  success: "✅",
  warning: "⚠️",
  danger: "🚫",
};

export const MAX_INDENT = 8;
