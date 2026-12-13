import pytest

from exceptions import ForbiddenException
from models.course import CourseDiscoveryFilters
from models.progress import ModuleProgressCreate
from services.course_service import CourseService
from services.module_service import ModuleService
from services.progress_service import ProgressService
from services.weekly_check import WeeklyService
from starter import AUTHOR, seed
from storage.sqlite_storage import SQLiteStorage


async def test_seeded_learning_cycle(tmp_path):
    db = SQLiteStorage(str(tmp_path / "catalog.db"))
    try:
        await seed(db)
        services = CourseService(db, content_path=str(tmp_path / "empty"))
        catalog = await services.discover_courses(CourseDiscoveryFilters(author_id=AUTHOR))
        assert len(catalog.courses) == 5
        assert sum(c.module_count for c in catalog.courses) == 16
        course = catalog.courses[0]
        _, summaries = await services.get_course_with_modules(course.id, "student")
        lesson = await ModuleService(db).get_module(course.id, summaries[0].id, "student")
        assert lesson.quiz.questions and lesson.flashcards and lesson.sandbox.expected_output
        assert len(lesson.case_questions) == 2
        assert len(lesson.flashcards) == 4
        original = await db.get("modules", lesson.id)
        before, after = lesson.content_markdown.split("## Case study · ")
        legacy = before + "## Interview rehearsal" + after.split("## Interview rehearsal")[1]
        for mid in [lesson.id, summaries[1].id]:
            await db.update(
                "modules",
                mid,
                {
                    "case_questions": [],
                    "flashcards": original["flashcards"][:2],
                    "content_markdown": legacy if mid == lesson.id else "Local notes",
                },
            )
        questions = lesson.quiz.questions
        await ProgressService(db).update_module_progress(
            "student",
            lesson.id,
            course.id,
            ModuleProgressCreate(
                action="submit_quiz", quiz_snapshot=questions, quiz_answers={"0": 0}, quiz_score=0
            ),
        )
        check = WeeklyService(db, None)
        first = await check.get("student", course.id, lesson.id)
        assert first["stage"] == "available"
        await seed(db)
        assert await check.get("student", course.id, lesson.id) == first
        upgraded = await db.get("modules", lesson.id)
        for key in ["flashcards", "quiz", "case_questions", "content_markdown", "created_at"]:
            assert upgraded[key] == original[key]
        await seed(db)
        assert await db.get("modules", lesson.id) == upgraded
        assert (await db.get("modules", summaries[1].id))["content_markdown"] == "Local notes"
        modules = await db.list("modules")
        assert len(modules) == 16
        prompts = [card["front"] for m in modules for card in m["flashcards"][2:]]
        assert any(all(t in q for t in ("90 ms", "15 ms", "12 ms")) for q in prompts)
        assert any("280 ms" in q and "50 ms" in q for q in prompts)
        with pytest.raises(ForbiddenException):
            await ModuleService(db).delete_module(course.id, lesson.id, "student")
    finally:
        await db.close()


async def test_seed_does_not_overwrite_collision(storage):
    await seed(storage)
    first = (await storage.list("courses"))[0]
    await storage.update("courses", first["id"], {"author_id": "someone-else"})
    with pytest.raises(ValueError):
        await seed(storage)
    assert (await storage.get("courses", first["id"]))["author_id"] == "someone-else"
