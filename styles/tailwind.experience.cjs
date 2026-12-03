// 由 scripts/migrate-head.mjs 从 experience.html 内联配置抽出，请勿手改主题以外的结构。
const forms = require('@tailwindcss/forms');
const containerQueries = require('@tailwindcss/container-queries');
const path = require('node:path');

module.exports = {
  content: [path.join(__dirname, '..', 'experience.html')],
  ...{
  "darkMode": "class",
  "theme": {
    "extend": {
      "colors": {
        "surface-container-high": "#e9e8e7",
        "surface-container-lowest": "#ffffff",
        "surface-container-low": "#f4f3f2",
        "primary": "#000000",
        "background": "#faf9f8",
        "secondary": "#5e5e5e",
        "outline": "#777777",
        "outline-variant": "#c6c6c6",
        "on-surface": "#1a1c1c",
        "on-surface-variant": "#474747",
        "on-primary": "#e2e2e2",
        "surface": "#faf9f8",
        "surface-dim": "#eeeeed",
        "surface-variant": "#f4f3f2"
      },
      "fontFamily": {
        "notoSerif": [
          "Noto Serif"
        ],
        "spaceGrotesk": [
          "Space Grotesk"
        ],
        "headline": [
          "Noto Serif"
        ],
        "body": [
          "Space Grotesk"
        ],
        "label": [
          "Space Grotesk"
        ]
      },
      "borderRadius": {
        "DEFAULT": "0px",
        "lg": "0px",
        "xl": "0px",
        "full": "9999px"
      }
    }
  }
},
  plugins: [forms, containerQueries],
};
