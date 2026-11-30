# Dark theme tokens

Choose Light, Dark, System or a palette in Settings → Appearance. Quick switches are available on sign-in and in the portal. The theme sets CSS variables before hydration and applies the user's chosen palette to the document.

The standard dark palette uses the values below. Use the semantic utilities in portal components. Midnight, Slate, OLED and the custom editor can override the surface ladder. [Theme CSS](../src/app/globals.css#L953)

| Token | Standard dark value | Use |
| --- | --- | --- |
| `--surface` | `oklch(0.225 0.012 255)` | Panels and dialogs |
| `--surface-2` | `oklch(0.27 0.014 255)` | Raised and secondary surfaces |
| `--line` | `oklch(0.32 0.014 255)` | Borders and separators |
| `--ink` | `oklch(0.94 0.005 255)` | Headings and primary text |
| `--body` | `oklch(0.80 0.01 255)` | Body text |
| `--muted-fg` | `oklch(0.64 0.012 255)` | Secondary text |
| `--link` | `oklch(0.72 0.14 260)` | Links and focusable actions |
| `--link-strong` | `oklch(0.75 0.13 260)` | Emphasized links |
| `--link-deep` | `oklch(0.78 0.12 260)` | Strongest link emphasis |
| `--scrim` | `oklch(0 0 0)` | Translucent overlays |
| `--avatar-bg` | `oklch(0.32 0.014 255)` | Avatar placeholder fill |

Keep print designs on their explicit light palette. Preserve the palette bridge and the corresponding formulas in [the custom theme utility](../src/lib/aics/theme-palette.ts) when changing surface tokens.

The [dark-theme release](https://github.com/Hachiiki/AICSPortal/pull/93) records Chromium verification and its Firefox and Safari coverage limits. [Test evidence](done/qa_evidence/ui-ux/dark-theme/)
