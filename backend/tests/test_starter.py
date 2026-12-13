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
        assert len(await db.list("modules")) == 16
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
