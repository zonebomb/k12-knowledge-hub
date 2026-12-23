"""Package the entire viewer (HTML + CSS + Core Data + All 13 Subject Question Bundles + JS) into one self-contained HTML file."""
import glob
import os

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST_DIR = os.path.join(ROOT_DIR, "dist")
OUT_FILE = os.path.join(DIST_DIR, "中小学知识图谱-单文件离线版.html")


def read_text(path: str) -> str:
    with open(path, encoding="utf-8") as f:
        return f.read()


def safe_js(code: str) -> str:
    # Prevent </script> inside JSON strings from closing the HTML script tag on any parser
    return code.replace("</script>", "<\\/script>").replace("</SCRIPT>", "<\\/SCRIPT>")


def main() -> None:
    os.makedirs(DIST_DIR, exist_ok=True)
    html = read_text(os.path.join(ROOT_DIR, "index.html"))
    css = read_text(os.path.join(ROOT_DIR, "styles.css"))
    katex_css = read_text(os.path.join(ROOT_DIR, "katex", "katex.min.css")).replace(
        "url(fonts/", "url(https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/fonts/"
    )
    katex_js = safe_js(read_text(os.path.join(ROOT_DIR, "katex", "katex.min.js")))
    katex_auto_js = safe_js(read_text(os.path.join(ROOT_DIR, "katex", "auto-render.min.js")))
    core_js = safe_js(read_text(os.path.join(ROOT_DIR, "data_core.js")))
    extras_js = safe_js(read_text(os.path.join(ROOT_DIR, "learning_extras.js")))
    gaokao_js = safe_js(read_text(os.path.join(ROOT_DIR, "gaokao_bench.js")))
    app_js = safe_js(read_text(os.path.join(ROOT_DIR, "app.js")))

    q_scripts = []
    for qpath in sorted(glob.glob(os.path.join(ROOT_DIR, "questions", "*.js"))):
        q_scripts.append(f"<script>\n{safe_js(read_text(qpath))}\n</script>")
    all_q_block = "\n".join(q_scripts)

    # Inline CSS
    html = html.replace(
        '<link rel="stylesheet" href="styles.css" />\n  <link rel="stylesheet" href="katex/katex.min.css" />',
        f"<style>\n{css}\n</style>\n<style>\n{katex_css}\n</style>",
    )

    # Inline katex + data_core.js + learning_extras.js + gaokao_bench.js + all questions/*.js + app.js
    bundle_scripts = (
        f"<script>\n{katex_js}\n</script>\n"
        f"<script>\n{katex_auto_js}\n</script>\n"
        f"<script>\n{core_js}\n</script>\n"
        f"<script>\n{extras_js}\n</script>\n"
        f"<script>\n{gaokao_js}\n</script>\n"
        f"{all_q_block}\n"
        f"<script>\n{app_js}\n</script>"
    )
    target_scripts = (
        '<script src="katex/katex.min.js"></script>\n'
        '  <script src="katex/auto-render.min.js"></script>\n'
        '  <script src="data_core.js"></script>\n'
        '  <script src="learning_extras.js"></script>\n'
        '  <script src="gaokao_bench.js"></script>\n'
        '  <script src="app.js"></script>'
    )
    assert target_scripts in html, "Could not find script tags in index.html"
    html = html.replace(target_scripts, bundle_scripts)

    with open(OUT_FILE, "w", encoding="utf-8") as f:
        f.write(html)

    size_mb = os.path.getsize(OUT_FILE) / (1024 * 1024)
    print(f"Built single-file HTML: {OUT_FILE} ({size_mb:.2f} MB)")


if __name__ == "__main__":
    main()
