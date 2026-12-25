export type PaletteId = "electric-blue" | "creative-purple" | "fresh-modern" | "warm-premium";

export interface PaletteConcept {
  id: PaletteId;
  letter: "A" | "B" | "C" | "D";
  name: string;
  mood: string;
  primary: string;
  secondary: string;
  accent: string;
  background: string;
  surface: string;
  text: string;
  muted: string;
  line: string;
  button: string;
  buttonText: string;
  buttonSecondary: string;
  buttonSecondaryText: string;
  card: string;
  cardBorder: string;
  glow: string;
}

export const PALETTES: PaletteConcept[] = [
  {
    id: "electric-blue",
    letter: "A",
    name: "Electric Blue",
    mood: "Bright blue, white, vivid cyan, deep navy.",
    primary: "#1D4ED8",
    secondary: "#0B1F4D",
    accent: "#06B6D4",
    background: "#F4F8FF",
    surface: "#FFFFFF",
    text: "#0B1B3A",
    muted: "#4B5B78",
    line: "#D7E3F7",
    button: "#1D4ED8",
    buttonText: "#FFFFFF",
    buttonSecondary: "#E0F7FC",
    buttonSecondaryText: "#0B1F4D",
    card: "#FFFFFF",
    cardBorder: "#D7E3F7",
    glow: "rgba(6, 182, 212, 0.22)",
  },
  {
    id: "creative-purple",
    letter: "B",
    name: "Creative Purple",
    mood: "Violet, lavender, white, electric blue.",
    primary: "#6D28D9",
    secondary: "#C4B5FD",
    accent: "#2563EB",
    background: "#F8F5FF",
    surface: "#FFFFFF",
    text: "#1E1B4B",
    muted: "#5B567A",
    line: "#E4DCF8",
    button: "#6D28D9",
    buttonText: "#FFFFFF",
    buttonSecondary: "#EDE9FE",
    buttonSecondaryText: "#4C1D95",
    card: "#FFFFFF",
    cardBorder: "#E4DCF8",
    glow: "rgba(109, 40, 217, 0.18)",
  },
  {
    id: "fresh-modern",
    letter: "C",
    name: "Fresh Modern",
    mood: "Turquoise, bright blue, white, soft mint.",
    primary: "#0F766E",
    secondary: "#2563EB",
    accent: "#2DD4BF",
    background: "#F3FFFC",
    surface: "#FFFFFF",
    text: "#0F2A2A",
    muted: "#4B6B68",
    line: "#D5EFEB",
    button: "#0F766E",
    buttonText: "#FFFFFF",
    buttonSecondary: "#D1FAF5",
    buttonSecondaryText: "#115E59",
    card: "#FFFFFF",
    cardBorder: "#D5EFEB",
    glow: "rgba(45, 212, 191, 0.24)",
  },
  {
    id: "warm-premium",
    letter: "D",
    name: "Warm Premium",
    mood: "Cream, orange, coral, dark charcoal.",
    primary: "#C2410C",
    secondary: "#FB7185",
    accent: "#EA580C",
    background: "#FBF6EE",
    surface: "#FFFCF7",
    text: "#1C1917",
    muted: "#6B5E55",
    line: "#E8D9C8",
    button: "#C2410C",
    buttonText: "#FFFFFF",
    buttonSecondary: "#FFE4D6",
    buttonSecondaryText: "#7C2D12",
    card: "#FFFCF7",
    cardBorder: "#E8D9C8",
    glow: "rgba(234, 88, 12, 0.16)",
  },
];

export const PALETTE_STORAGE_KEY = "leo.palette.pending";

export function isPaletteId(value: string | null): value is PaletteId {
  return PALETTES.some((palette) => palette.id === value);
}
