import type { CSSProperties } from "react";
import { useTheme } from "../theme/useTheme";

export function ThemePicker() {
  const { availableThemes, currentThemeId, setTheme } = useTheme();

  return (
    <section className="theme-picker" aria-label="界面皮肤">
      <div className="theme-picker-copy">
        <p className="eyebrow">界面皮肤</p>
        <h2>按你的观演情绪切一套舞台氛围</h2>
      </div>
      <div className="theme-chip-row">
        {availableThemes.map((theme) => (
          <button
            key={theme.id}
            type="button"
            className={`theme-chip ${currentThemeId === theme.id ? "is-active" : ""}`}
            onClick={() => setTheme(theme.id)}
            style={
              {
                "--preview-accent": theme.tokens.accentStrong,
                "--preview-surface": theme.tokens.surfaceHero,
                "--preview-highlight": theme.tokens.accentGold,
              } as CSSProperties
            }
          >
            <span className="theme-chip-preview" aria-hidden="true" />
            <strong>{theme.shortName}</strong>
            <span>{theme.description}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
