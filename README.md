# Resume

个人简历 / 作品集站点，纯静态 HTML，GitHub Pages 发布到 https://imtangyujing.cn 。

```bash
npm install
npm run dev      # 本地预览（带 /api 接口）：http://localhost:8000
npm run build    # 重新生成 assets/ 下的 CSS、字体、噪点纹理
```

## 项目概览

- 页面是独立的 HTML 文件，样式与交互写在各页内联的 `<style>` / `<script>` 里
- Tailwind CSS 在构建期预编译成 `assets/css/<page>.css`，页面不再加载 CDN 版 Tailwind
- 字体（Noto Serif、Space Grotesk、Material Symbols 图标子集）全部自托管在 `assets/fonts/`
- 图片统一为 WebP
- 线上无后端：页面直接读 `data/*.json`；本地 `npm run dev` 时才会请求 `/api/*`

## 目录结构

```text
.
├── index.html / works.html / experience.html / about.html   # 四个页面
├── Image/                     # 页面用到的插图（WebP）
├── data/                      # 页面内容与作品卡片数据（JSON）+ 封面图（WebP）
├── assets/
│   ├── css/                   # 构建产物：fonts.css + 每页 Tailwind CSS
│   ├── fonts/                 # 构建产物：自托管字体与图标子集
│   └── img/                   # 构建产物：noise.svg、favicon.svg
├── styles/
│   ├── input.css              # Tailwind 入口
│   └── tailwind.<page>.cjs    # 每页主题配置（从原内联 tailwind.config 抽出）
├── scripts/
│   ├── build.mjs              # 生成 assets/（CSS + 字体 + 图标子集 + 噪点图）
│   ├── lib/subset-icons.mjs   # Material Symbols 图标子集（显式保留连字输出字形）
│   ├── optimize-images.mjs    # 引用到的 PNG/JPG → WebP，并改写引用
│   ├── audit.mjs              # 静态服务器 + Playwright：请求清单、体积、控制台报错、截图
│   ├── import-wechat-links.js # 批量导入公众号文章
│   └── serve.sh               # 本地预览脚本
└── server.js                  # 本地开发用的 Express 服务（提供 /api/*）
```

## 页面说明

- `index.html`：首页，含树、落叶、时间轴动效；移动端把作品集 / 经历 / 关于三段并入同一页
- `works.html`：作品集，折页式 gallery 展示，带左右翻页与分类切换
- `experience.html`：经历，摊开的书册 / 左右翻页叙事
- `about.html`：个人介绍、肖像、联系方式

## 本地预览

```bash
npm run dev            # http://localhost:8000
bash scripts/serve.sh  # 同上
bash scripts/serve.sh 9000
```

直接双击 HTML 也能看，但 `works.html` 的卡片数据依赖 `data/portfolio-cards.json` 的相对路径请求，建议用本地服务预览。

### `/api/*` 与静态回退

页面里的数据加载函数会先判断主机名：

- `localhost` / `127.0.0.1` / `::1`：先请求 `/api/*`，失败再回退到 `data/*.json`
- 其他主机（线上）：直接请求 `data/*.json`，不再发出必然 404 的 `/api` 请求

接口说明：

- `/api/portfolio/cards`：数据源 `data/portfolio-sources.json`，入口 `server.js`
- 支持 `manual`（手动维护指标与外链）与 `json`（从外部 JSON 接口取实时数据）两种数据源
- 微信公众号、小红书的公开实时数据接口限制较多，目前是"页面展示 + 取数结构 + 可配置外链"先搭好

### 批量导入公众号文章

1. 把公众号链接逐行写进 `data/wechat-links.txt`
2. 运行 `npm run import:wechat`

脚本会抓取标题、尝试抓封面图，生成或更新 `Portfolio` 卡片并写回 `data/portfolio-sources.json`。新卡片排在前面；已存在的链接会更新而不是重复新增；左下角指标默认写成"阅读量"。

```bash
node scripts/import-wechat-links.js --dry-run
node scripts/import-wechat-links.js --append
node scripts/import-wechat-links.js --file data/wechat-links.txt
```

## 构建与性能

`assets/` 下的文件是构建产物，改了页面或主题配置后要重新跑：

```bash
npm run build
```

它会做三件事：

1. 按 `styles/tailwind.<page>.cjs` 预编译每页的 Tailwind CSS（含 forms、container-queries 插件）
2. 复制 Noto Serif / Space Grotesk 的 latin 子集，并生成 `assets/css/fonts.css`
3. 从 Material Symbols 里抽取页面实际用到的图标，生成几 KB 的图标子集

图标子集用 `scripts/lib/subset-icons.mjs`：Material Symbols 的图标连字在 `rlig` / `rclt` 特性里，默认的 GSUB 字形闭包会把整套 6000+ 图标都带上（1.3 MB），所以这里显式保留"字母 + 连字输出字形"并关闭闭包。**新增图标时**，在 `scripts/build.mjs` 的 `BASE_ICONS` 里补一行再跑 `npm run build`，否则页面上会显示成文字。

图片优化（一次性迁移用，之后新增图片也可以再跑）：

```bash
npm run images                 # 转换并改写引用，保留原图
node scripts/optimize-images.mjs --prune   # 转换后删除原图（原图仍在 git 历史里）
```

验收脚本（自带静态服务器，模拟 GitHub Pages 的无后端环境）：

```bash
npm run audit          # 本地路径
npm run audit:pages    # 用线上域名访问，验证不走 /api 的那条路径
```

它会输出每个页面的请求清单、传输体积、控制台报错、失败请求，并保存整页截图到 `.preview/audit/`。

## 协作约定

- 默认主分支 `main`，GitHub Pages 直接发布仓库根目录
- 文本文件统一 UTF-8 + LF；图片等二进制文件不做换行处理
- `.preview/`、`.claude/`、`node_modules/`、系统文件不纳入版本控制
- 提交前跑 `git status`，确认没有误提交本地临时文件
- 改动页面样式或新增图标后，记得跑 `npm run build` 并把 `assets/` 一起提交

## 已知问题

- `data/portfolio-cards.json` 里有一张卡片的 `imageUrl` 指向 `lh3.googleusercontent.com` 的旧链接，该地址当前返回 400，线上会显示裂图，需要换成新的图片地址
