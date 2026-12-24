import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["'Inter Variable'", "system-ui", "sans-serif"],
        mono: ["'JetBrains Mono Variable'", "ui-monospace", "monospace"],
      },
      borderRadius: {
        card: "18px",
        inner: "12px",
      },
      colors: {
        canvas: "var(--bg-canvas)",
        sidebar: "var(--bg-sidebar)",
        surface: "var(--bg-surface)",
        elevated: "var(--bg-elevated)",
        mutedbg: "var(--bg-muted)",
        border: {
          subtle: "var(--border-subtle)",
          strong: "var(--border-strong)",
          focus: "var(--border-focus)",
        },
        txt: {
          primary: "var(--text-primary)",
          secondary: "var(--text-secondary)",
          muted: "var(--text-muted)",
        },
        accent: {
          primary: "var(--accent-primary)",
          hover: "var(--accent-hover)",
          soft: "var(--accent-soft)",
        },
        btn: {
          bg: "var(--btn-primary-bg)",
          hover: "var(--btn-primary-hover)",
          fg: "var(--btn-primary-fg)",
        },
        status: {
          backlog: "var(--status-backlog)",
          todo: "var(--status-todo)",
          progress: "var(--status-progress)",
          review: "var(--status-review)",
          done: "var(--status-done)",
        },
        danger: {
          DEFAULT: "var(--danger)",
          bg: "var(--danger-bg)",
          border: "var(--danger-border)",
        },
        success: {
          pill: "var(--success-pill)",
          fg: "var(--success-pill-fg)",
        },
      },
      boxShadow: {
        drag: "0 18px 36px -12px rgba(0, 0, 0, 0.72)",
      },
    },
  },
  plugins: [],
};

export default config;
