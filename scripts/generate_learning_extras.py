"""Generate age-grouped English daily sentences, 6-level vocabulary (Primary/Junior/Senior/CET4/CET6/IELTS), and expanded K-12 + extracurricular poems & classical prose."""
import json
import os

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Keep existing ENGLISH_BY_STAGE from previous version by importing or defining cleanly
from generate_learning_extras_data import ENGLISH_BY_STAGE, VOCAB_BY_STAGE, POEMS_BY_STAGE  # noqa: E402


def main() -> None:
    payload = {
        "englishByStage": ENGLISH_BY_STAGE,
        "vocabByStage": VOCAB_BY_STAGE,
        "poemsByStage": POEMS_BY_STAGE,
    }
    out_path = os.path.join(ROOT_DIR, "learning_extras.js")
    with open(out_path, "w", encoding="utf-8") as f:
        f.write("window.LEARNING_EXTRAS = ")
        json.dump(payload, f, ensure_ascii=False, indent=None, separators=(",", ":"))
        f.write(";\n")
    print(f"Generated {out_path}")


if __name__ == "__main__":
    main()
