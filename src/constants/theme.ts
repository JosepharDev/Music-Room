export const colors = {
    bg: '#0f0f0f',
    surface: '#1d1d1d',
    surface2: '#2a2a2a',
    text: '#ffffff',
    muted: '#9a9a9a',
    accent: '#ffb020',
    onAccent: '#1a1100',
    success: '#4ade80',
    danger: '#ff6b6b',
} as const;

export const spacing = {
    xs: 4,
    sm:8,
    md:12,
    lg:16,
    xl:24,
    xxl:32,
} as const;

export const radius = {
    sm: 8,
    md:12,
    lg:16,
    pill: 999,
} as const;

export const fontSize = {
    xs: 12,
    sm: 14,
    md:16,
    lg:20,
    xl:24,
    xxl:32,
} as const;

export const fontWeight = {
    regular: '400',
    medium: '500',
    semibold: '600',
    bold: '700',
} as const;

export const theme = {colors, spacing, radius, fontSize, fontWeight};
export type Theme = typeof theme;