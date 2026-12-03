// 由 scripts/migrate-head.mjs 从 works.html 内联配置抽出，请勿手改主题以外的结构。
const forms = require('@tailwindcss/forms');
const containerQueries = require('@tailwindcss/container-queries');
const path = require('node:path');

module.exports = {
  content: [path.join(__dirname, '..', 'works.html')],
  ...{
  "darkMode": "class",
  "theme": {
    "extend": {
      "colors": {
        "surface-container-low": "#f4f3f2",
        "on-surface-variant": "#474747",
        "on-primary": "#e2e2e2",
        "surface-container-highest": "#e3e2e1",
        "surface": "#faf9f8",
        "on-background": "#1a1c1c",
        "surface-bright": "#faf9f8",
        "primary-fixed": "#5e5e5e",
        "outline-variant": "#c6c6c6",
        "outline": "#777777",
        "surface-container-lowest": "#ffffff",
        "on-surface": "#1a1c1c",
        "primary": "#000000",
        "primary-container": "#3b3b3b",
        "surface-container": "#eeeeed",
        "background": "#faf9f8"
      },
      "fontFamily": {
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
