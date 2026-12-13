import json
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock

import pytest

from config import Settings
from exceptions import AIServiceException, ConflictException, NotFoundException
from models.progress import ModuleProgressCreate
from models.weekly_check import Step
from services.ai_generation_service import AIGenerationService
from services.progress_service import ProgressService
from services.weekly_check import WeeklyService
from storage.json_storage import JSONStorage
from storage.sqlite_storage import SQLiteStorage

Q = {
    "question": "Which operation drops items?",
    "options": ["map", "filter"],
    "correct_index": 1,
    "review_prompt": "Select only paid orders.",
    "review_answer": "filter",
}
STUDENT = {"understanding": "I think all items stay.", "question": "Why can the count change?"}
CHECK = {
    "transfer": "Keep available titles. Handle an empty shelf.",
    "transfer_key": "Exclude unavailable titles and return [] when empty.",
    "recall": "Explain how selection changes a collection.",
    "recall_key": "A predicate decides which items stay.",
}
GRADE = {
    "transfer": {"outcome": "missed", "reason": "The empty case was missing."},
    "recall": {"outcome": "met", "reason": "Identified the predicate."},
}


@pytest.fixture(params=["json", "sqlite"])
async def setup(request, tmp_path, monkeypatch):
    db = (
        JSONStorage(str(tmp_path))
        if request.param == "json"
        else SQLiteStorage(str(tmp_path / "study.db"))
    )
    await db.create("users", {"id": "u", "token_balance": 10})
    await db.create(
        "courses",
        {
            "id": "c",
            "title": "Arrays",
            "author_id": "u",
            "visibility": "private",
            "ai_enabled": True,
        },
    )
    await db.create(
        "modules",
        {
            "id": "m",
            "course_id": "c",
            "title": "Selection",
            "order_index": 0,
            "quiz": {"questions": [Q]},
        },
    )
    now = [datetime(2026, 1, 1, tzinfo=timezone.utc)]
    svc = WeeklyService(db, Settings(_env_file=None, debug=True), lambda: now[0])
    llm = AsyncMock()
    monkeypatch.setattr(AIGenerationService, "_call_llm", llm)
    progress = ProgressService(db)
    await progress.update_module_progress(
        "u",
        "m",
        "c",
        ModuleProgressCreate(
            action="submit_quiz", quiz_snapshot=[Q], quiz_answers={"0": 0}, quiz_score=0
        ),
    )
    await progress.update_module_progress("u", "m", "c", ModuleProgressCreate(action="complete"))
    initial = await svc.get("u", "c", "m")

    async def act(action, **kwargs):
        return await svc.submit(
            "u", "c", "m", Step(check_id=initial["id"], action=action, **kwargs)
        )

    yield db, now, svc, llm, act
    if request.param == "sqlite":
        await db.close()


async def test_teach_delay_blind_order_scoring_and_replay(setup):
    db, now, svc, llm, act = setup
    llm.side_effect = [json.dumps(x) for x in [STUDENT, CHECK, GRADE]]
    assert (await act("enroll"))["stage"] == "waiting"
    await act("teach", text="Only matching items stay.")
    await act("teach", text="Only matching items stay.")
    await act("clarify", text="The predicate may reject every item.")
    now[0] += timedelta(days=7, microseconds=-1)
    with pytest.raises(ConflictException):
        await act("start")
    now[0] += timedelta(microseconds=1)
    assert (await svc.list_checks("u"))[0]["stage"] == "due"
    view = await act("start")
    assert view["prompt"] == CHECK["transfer"]
    assert CHECK["recall"] not in str(view) and CHECK["transfer_key"] not in str(view)
    with pytest.raises(ConflictException):
        await act("recall", text="Too early", assisted=False)
    answer = await act("transfer", text="Get available titles", assisted=False)
    assert answer["prompt"] == CHECK["recall"] and CHECK["recall_key"] not in str(answer)
    with pytest.raises(ConflictException):
        await act("transfer", text="Replace my answer", assisted=False)
    await act("recall", text="Use a predicate.", assisted=True)
    result = await act("grade")
    assert result["results"]["transfer"]["outcome"] == "missed"
    assert result["results"]["recall"]["assisted"]
    assert result["taught"] and result["baseline"] == 0
    assert await act("grade") == result
    assert llm.await_count == 3
    assert (await db.get("users", "u"))["token_balance"] == 7
    original = await ProgressService(db).get_module_progress("u", "m", "c")
    assert original.status == "completed" and original.quiz_attempts == 1
    assert original.has_current_quiz_attempt
    assert "weekly_checks" not in original.model_dump()
    assert "transfer_key" not in str(original.model_dump())
    assert not await svc.list_checks("other")


async def test_skip_teaching_stale_access_and_bad_provider(setup):
    db, now, svc, llm, act = setup
    await act("enroll")
    now[0] += timedelta(days=8)
    with pytest.raises(ConflictException):
        await act("teach", text="I want a hint")
    llm.return_value = "invalid"
    with pytest.raises(AIServiceException):
        await act("start")
    assert (await db.get("users", "u"))["token_balance"] == 10
    assert (await svc.list_checks("u"))[0]["stage"] == "due"
    await db.update("modules", "m", {"quiz": {"questions": [{**Q, "correct_index": 0}]}})
    assert not await svc.list_checks("u")
    updated = await ProgressService(db).get_module_progress("u", "m", "c")
    assert not updated.has_current_quiz_attempt
    with pytest.raises(ConflictException):
        await act("start")
    with pytest.raises(NotFoundException):
        await svc.get("other", "c", "m")


async def test_shortened_quiz_requires_retake_and_restoring_recovers_check(setup):
    db, _, service, _, act = setup
    initial = await act("enroll")
    # Change to a different quiz with two questions, then drop its final question.
    new = {**Q, "question": "Which operation can shrink a list?"}
    quiz = [new, Q]
    await db.update("modules", "m", {"quiz": {"questions": quiz}})
    progress = ProgressService(db)

    async def attempt(snapshot, answers):
        return await progress.update_module_progress(
            "u",
            "m",
            "c",
            ModuleProgressCreate(
                action="submit_quiz", quiz_snapshot=snapshot, quiz_answers=answers, quiz_score=0
            ),
        )

    await attempt(quiz, {"0": 1, "1": 0})
    assert (await service.get("u", "c", "m"))["baseline"] == 50
    await db.update("modules", "m", {"quiz": {"questions": [new]}})
    with pytest.raises(ConflictException):
        await service.get("u", "c", "m")
    result = await attempt([new], {"0": 1})
    assert (await service.get("u", "c", "m"))["baseline"] == 100
    await db.update("modules", "m", {"quiz": {"questions": [Q]}})
    assert (await service.get("u", "c", "m"))["id"] == initial["id"]
    assert (await service.list_checks("u"))[0]["stage"] == "waiting"

    # An extension present at the first attempt must be distinguishable from a removed question.
    await db.update(
        "module_progress", result.id, {"quiz_history": [], "extra_quiz_questions": [new]}
    )
    result = await attempt([Q, new], {"0": 1, "1": 0})
    assert result.has_current_quiz_attempt
    saved = await service.get("u", "c", "m")
    await db.update("module_progress", result.id, {"extra_quiz_questions": [new, Q]})
    assert await service.get("u", "c", "m") == saved
    history = result.quiz_history
    history[0].pop("course_question_count", None)
    await db.update("module_progress", result.id, {"quiz_history": history})
    with pytest.raises(ConflictException):
        await service.get("u", "c", "m")


async def test_cross_prompt_leak_never_charged(setup):
    db, now, svc, llm, act = setup
    await act("enroll")
    now[0] += timedelta(days=7)
    for part, other in (("transfer", "recall"), ("recall", "transfer")):
        llm.return_value = json.dumps({**CHECK, part: CHECK[part] + " " + CHECK[other + "_key"]})
        with pytest.raises(AIServiceException):
            await act("start")
    assert (await db.get("users", "u"))["token_balance"] == 10
    assert (await svc.get("u", "c", "m"))["stage"] == "due"
