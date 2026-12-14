import {
  defaultCssVariablesResolver,
  type CSSVariablesResolver,
  type MantineThemeOverride,
} from "@mantine/core";

// Дефолтный dimmed Mantine (gray-6 #868e96) на белом даёт ≈3.32:1 — ниже WCAG AA.
// #736f7d на белом ≈4.88:1 и остаётся светлее основного текста #6b6375 (≈5.73:1).
const dimmed = "#736f7d";

export const theme: MantineThemeOverride = {
  // Дефолтный blue-6 (#228be6) даёт 3.55:1 с белым — ниже AA. blue-8 (#1971c2) — ≈5.02:1.
  // В тёмной схеме остаётся дефолтный 8, чтобы не менять её (вне объёма).
  primaryShade: { light: 8, dark: 8 },
};

export const cssVariablesResolver: CSSVariablesResolver = (theme) => {
  const variables = defaultCssVariablesResolver(theme);
  return {
    ...variables,
    light: { ...variables.light, "--mantine-color-dimmed": dimmed },
  };
};
