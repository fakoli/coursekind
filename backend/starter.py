"""Install the reviewed starter edition, independently of learner accounts."""

import asyncio
import json
from datetime import datetime, timezone
from pathlib import Path
from uuid import NAMESPACE_URL, uuid5

from models.course import Course
from models.module import Module, ModuleCreate
from utils.card_identity import identified_cards

AUTHOR = "coursekind-studio"


def stable_id(name):
    return str(uuid5(NAMESPACE_URL, "coursekind:starter:v1:" + name))


def lesson_data(course, entry, index):
    correct = entry["answer"]
    options = list(entry["alternatives"])
    position = sum(entry["slug"].encode()) % (len(options) + 1)
    options.insert(position, correct)
    body = (
        f"## Make a prediction\n\n{entry['predict']}\n\n"
        f"## Work through the decision\n\n{entry['example']}\n\n"
        f"## Try it\n\n{entry['exercise']}\n\n"
        f"[Open the companion reading or lab]({course['source']})\n\n"
        f"## Interview rehearsal\n\n{entry['interview']} "
        "State your assumptions and one observation that would change your decision. "
        "Then try the quiz, teach the idea to a beginner and schedule a fresh problem."
    )
    return ModuleCreate(
        title=entry["title"],
        order_index=index,
        description=entry["objective"],
        objectives=[entry["objective"]],
        content_markdown=body,
        flashcards=[
            {"front": entry["prompt"], "back": entry["principle"]},
            {"front": entry["review"], "back": entry["review_answer"]},
        ],
        quiz={
            "questions": [
                dict(
                    question=entry["question"],
                    options=options,
                    correct_index=position,
                    objective=entry["objective"],
                    explanation=entry["explanation"],
                    review_prompt=entry["review"],
                    review_answer=entry["review_answer"],
                )
            ]
        },
        sandbox=dict(
            language="javascript",
            instructions=entry["exercise"],
            starter_code=entry["setup"],
            solution_code=entry["solution"],
            expected_output=entry["output"],
        ),
    )


async def seed(db):
    source = Path(__file__).with_name("starter_catalog.json")
    catalog = json.loads(source.read_text(encoding="utf-8"))
    cases = json.loads(source.with_name("starter_cases.json").read_text(encoding="utf-8"))
    now = datetime.now(timezone.utc)
    seen = set()
    async with db.transaction():
        for spec in catalog:
            cid = stable_id(spec["slug"])
            course = Course(
                id=cid,
                author_id=AUTHOR,
                author_name="CourseKind Studio",
                title=spec["title"],
                description=spec["description"],
                difficulty=spec["difficulty"],
                tags=["starter", spec["topic"]],
                visibility="public",
                ai_enabled=True,
                instructions=dict(
                    purpose=spec["description"],
                    target_audience="Engineering candidates",
                    learning_objectives=[e["objective"] for e in spec["lessons"]],
                ),
                created_at=now,
                updated_at=now,
            )
            existing = await db.get("courses", cid)
            if cid in seen or existing and existing.get("author_id") != AUTHOR:
                raise ValueError("Starter course ID conflict")
            seen.add(cid)
            if not existing:
                await db.create("courses", course.model_dump(mode="json"))
            for index, entry in enumerate(spec["lessons"]):
                mid = stable_id(spec["slug"] + "/" + entry["slug"])
                data = lesson_data(spec, entry, index).model_dump(mode="json")
                data["flashcards"] = identified_cards(mid, data["flashcards"])
                old = await db.get("modules", mid)
                if mid in seen or old and old.get("course_id") != cid:
                    raise ValueError("Starter module ID conflict")
                seen.add(mid)
                # Only upgrade the exact v1 content. Keep the graded quiz, stable
                # card identities and all learner records intact across editions.
                if old and (
                    old.get("case_questions")
                    or any(old.get(key) != value for key, value in data.items())
                ):
                    continue
                case = cases[spec["slug"] + "/" + entry["slug"]]
                changes = {
                    "content_markdown": data["content_markdown"].replace(
                        "## Interview rehearsal",
                        f"## Case study · {case['title']}\n\n{case['brief']}\n\n"
                        f"### Worked example\n\n{case['reasoning']}\n\n"
                        f"### Change one assumption\n\n{case['challenge']}\n\n"
                        "## Interview rehearsal",
                    ),
                    "case_questions": case["checks"],
                    "flashcards": identified_cards(
                        mid,
                        data["flashcards"]
                        + [
                            {
                                "front": q["question"],
                                "back": q["options"][q["correct_index"]] + ". " + q["explanation"],
                            }
                            for q in case["checks"]
                        ],
                    ),
                }
                module = Module(
                    id=mid, course_id=cid, created_at=now, updated_at=now, **(data | changes)
                )
                record = module.model_dump(mode="json")
                if old:
                    fields = {key: record[key] for key in (*changes, "updated_at")}
                    await db.update("modules", mid, fields)
                else:
                    await db.create("modules", record)


async def main():
    from config import get_settings
    from storage import get_storage_backend

    settings = get_settings()
    if settings.storage_backend != "sqlite":
        raise ValueError("The hosted starter installer requires SQLite")
    db = get_storage_backend(settings)
    try:
        await seed(db)
    finally:
        await db.close()


if __name__ == "__main__":
    asyncio.run(main())
