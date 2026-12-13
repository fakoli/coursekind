import json
from pathlib import Path

ROOT = Path(__file__).parents[1]


def test_case_coverage_and_teaching_quality():
    cases = json.loads((ROOT / "starter_cases.json").read_text())
    courses = json.loads((ROOT / "starter_catalog.json").read_text())
    keys = {c["slug"] + "/" + lesson["slug"] for c in courses for lesson in c["lessons"]}
    assert set(cases) == keys and len(cases) == 16
    seen = set()
    for case in cases.values():
        assert len(case["brief"]) > 90 and len(case["reasoning"]) > 170
        assert len(case["challenge"]) > 80 and len(case["checks"]) == 2
        for check in case["checks"]:
            assert check["question"] not in seen
            seen.add(check["question"])
            assert len(check["explanation"]) > 50
            assert len(set(check["options"])) == 3 and 0 <= check["correct_index"] < 3
            assert all(o.strip() for o in check["options"])
    assert len(seen) == 32
