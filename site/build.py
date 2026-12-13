"""Render a standalone public catalog from the same lessons as the installer."""
import json
from html import escape
from pathlib import Path
from shutil import copyfile
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
DATA = ROOT.parent / "backend"


def catalog():
    courses = json.loads((DATA / "starter_catalog.json").read_text(encoding="utf8"))
    cases = json.loads((DATA / "starter_cases.json").read_text(encoding="utf8"))
    for index, course in enumerate(courses, 1):
        url = urlsplit(course["source"])
        if url.scheme != "https" or url.netloc != "sekoudoumbouya.com":
            raise ValueError("Review the companion link before publishing")
        lessons = course["lessons"]
        yield (f'<details id="course-{escape(course["slug"])}">'
               f'<summary><b class="num">{index:02}</b>{escape(course["title"])}'
               f'<small>{len(lessons)} lessons</small></summary>'
               f'<p>{escape(course["description"])}</p>')
        for lesson in lessons:
            case = cases[course["slug"] + "/" + lesson["slug"]]
            yield (f'<h3>{escape(lesson["title"])}</h3>'
                   f'<p>{escape(lesson["objective"])} {escape(case["brief"])}</p>')
        yield f'<a href="{escape(course["source"])}">Open companion reading ↗</a></details>'


def build(destination):
    destination.mkdir(exist_ok=True)
    template = (ROOT / "index.html").read_text(encoding="utf8")
    html = template.replace("<!-- CATALOG -->", "\n".join(catalog()))
    (destination / "index.html").write_text(html, encoding="utf8")
    for name in ("app.js", "style.css", "mark.svg"):
        copyfile(ROOT / name, destination / name)


if __name__ == "__main__":
    build(ROOT / "dist")
