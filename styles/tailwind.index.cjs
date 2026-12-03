// 由 scripts/migrate-head.mjs 从 index.html 内联配置抽出，请勿手改主题以外的结构。
const forms = require('@tailwindcss/forms');
const containerQueries = require('@tailwindcss/container-queries');
const path = require('node:path');

module.exports = {
  content: [path.join(__dirname, '..', 'index.html')],
  ...{
  "darkMode": "class",
  "theme": {
    "extend": {
      "colors": {
        "surface-bright": "#faf9f8",
        "surface-container-lowest": "#faf9f8",
        "on-secondary-container": "#1b1c1c",
        "on-primary": "#e2e2e2",
        "surface-container": "#faf9f8",
        "primary": "#000000",
        "outline-variant": "#000000",
        "surface": "#faf9f8",
        "background": "#faf9f8",
        "outline": "#000000"
      },
      "borderRadius": {
        "DEFAULT": "0px",
        "lg": "0px",
        "xl": "0px",
        "full": "0px"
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
      }
    }
  }
},
  plugins: [forms, containerQueries],
};
