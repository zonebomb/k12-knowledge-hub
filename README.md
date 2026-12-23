# 中小学全学科知识图谱与自适应学习平台（纯前端 / 离线单文件版）

纯静态前端项目，无需后端服务器或数据库，支持直接部署到 **GitHub Pages**，也可本地双击 `index.html` 或打包为单文件离线 HTML 在电脑、手机横竖屏上使用。

## 核心功能

- **知识图谱探索**：覆盖 13 个学科、4,422 个知识点、7,077 条先修关系，支持交互式 SVG 先修图谱、全局检索、掌握标准与 B 站名师讲课视频直达（支持自定义收藏 BV 号）。
- **自适应前置诊断**：支持单点深度回溯诊断与整册综合筛查，答错沿先修边定位底层薄弱知识点，并生成诊断历史记录。
- **全科题库 & 高考真题练习**：内置 17,856 道基础题库 + 3,126 道高考真题（2010–2024），内置 KaTeX 数学公式排版引擎；支持**自定义批量录入题目**加入题库练习。
- **分龄英语每日一句**：按小学低段、小学高段、初中、高中分类，支持浏览器语音朗读、慢速跟读与打卡。
- **背诵打卡（单词 & 古诗文）**：涵盖小学、初中、高中、四级（CET-4）、六级（CET-6）、雅思（IELTS）核心词汇，以及大纲必背/课外拓展古诗词与文言文，支持遮盖自测模式。
- **多孩子档案 & 拍照识题**：支持多孩子独立档案切换、导出/导入 JSON 备份；错题本支持错题重练、拍照/截图上传并可选配置 DeepSeek / OpenAI 兼容 API 自动识别与匹配知识点。

## 本地使用与打包

1. **直接网页运行**：双击根目录 `index.html`，或使用任意静态文件服务器（如 `python -m http.server 8000`）。
2. **部署到 GitHub Pages**：将本仓库推送至 GitHub 后，在仓库 `Settings -> Pages` 选择 `main` 分支根目录即可免费托管上线。
3. **打包为单文件离线 HTML**：
   ```bash
   python scripts/build_single_html.py
   ```
   生成的单文件将位于 `dist/中小学知识图谱-单文件离线版.html`。

## 数据来源与开源协议

- 知识图谱与基础题库数据来源于 [xiaoyang111222/cn-math-taxonomy](https://github.com/xiaoyang111222/cn-math-taxonomy)（**CC BY-NC 4.0**，仅限非商业学习与研究使用，请保留署名）。
- 高考真题数据来源于 [OpenLMLab/GAOKAO-Bench](https://github.com/OpenLMLab/GAOKAO-Bench) 与 [OpenLMLab/GAOKAO-Bench-Updates](https://github.com/OpenLMLab/GAOKAO-Bench-Updates)。
- 数学公式渲染使用 [KaTeX](https://katex.org/)（MIT License）。
