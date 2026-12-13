import json
import tempfile
import unittest
from html import escape
from pathlib import Path

from build import DATA, build


class CatalogTest(unittest.TestCase):
    def test_public_files_and_catalog(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            build(root)
            self.assertEqual({p.name for p in root.iterdir()},
                             {"index.html", "app.js", "style.css", "mark.svg"})
            html = (root / "index.html").read_text(encoding="utf8")
            courses = json.loads((DATA / "starter_catalog.json").read_text(encoding="utf8"))
            self.assertEqual(html.count('<details id="course-'), len(courses))
            for course in courses:
                self.assertIn(escape(course["title"]), html)
                for lesson in course["lessons"]:
                    self.assertIn(f'<h3>{escape(lesson["title"])}</h3>', html)
            for anchor in ("try", "courses", "method", "main"):
                self.assertEqual(html.count(f'id="{anchor}"'), 1)
                self.assertIn(f'href="#{anchor}"', html)
            self.assertNotIn("<!-- CATALOG -->", html)
            self.assertNotIn('src="/', html)
            self.assertNotIn("solution_code", html)
