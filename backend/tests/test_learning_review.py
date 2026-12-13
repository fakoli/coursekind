"""Study evidence follows the prompt seen by the learner."""

from datetime import datetime, timedelta, timezone

import pytest

from exceptions import ConflictException, ValidationException
from services.learning_review import capture_attempt, due_review, record_recall

NOW = datetime(2026, 12, 12, tzinfo=timezone.utc)
DAY = timedelta(days=1)
Q = {
    "question": "Keep only even numbers?",
    "options": ["map", "filter"],
    "correct_index": 1,
    "review_prompt": "Keep only paid orders. Which operation?",
    "review_answer": "filter",
}
MODULE = {"id": "m", "title": "Arrays", "course_id": "c", "quiz": {"questions": [Q]}}


def missed():
    progress = {}
    attempt = capture_attempt(progress, MODULE, [Q], {"0": 0}, NOW)
    progress["quiz_history"] = [attempt]
    return progress


def test_due_after_a_day_even_after_correct_retry():
    p = missed()
    retry = capture_attempt(p, MODULE, [Q], {"0": 1}, NOW)
    assert retry["score"] == 100 and retry["version_attempt"] == 2
    assert p["quiz_history"][0]["items"][0]["chosen"] == "map"
    assert not due_review(p, MODULE, NOW + DAY - timedelta(seconds=1))
    review = due_review(p, MODULE, NOW + DAY)
    assert review["prompt"] == Q["review_prompt"] and review["alternate"]
    assert review["answer"] == "filter"
    with pytest.raises(ConflictException):
        record_recall(p, MODULE, review["id"], "again", False, NOW)
    with pytest.raises(ValidationException):
        record_recall(p, MODULE, review["id"], "remembered", False, NOW + DAY)
    record_recall(p, MODULE, review["id"], "again", False, NOW + DAY)
    assert not due_review(p, MODULE, NOW + DAY)
    new = due_review(p, MODULE, NOW + DAY * 2)
    assert new["id"] != review["id"]
    with pytest.raises(ConflictException):
        record_recall(p, MODULE, review["id"], "again", False, NOW + DAY * 2)
    record_recall(p, MODULE, new["id"], "remembered", True, NOW + DAY * 2)
    assert not due_review(p, MODULE, NOW + DAY * 3)
    assert [a["outcome"] for a in p["recall_history"]] == ["again", "remembered"]


def test_revision_or_incomplete_answers_cannot_reuse_an_old_key():
    p = missed()
    q2 = {**Q, "options": ["sort", "filter"]}
    changed = {**MODULE, "quiz": {"questions": [q2]}}
    assert not due_review(p, changed, NOW + DAY)
    with pytest.raises(ConflictException):
        capture_attempt(p, changed, [Q], {"0": 1}, NOW)
    for answers in [{}, {"0": -1}, {"0": 2}, {"1": 0}]:
        with pytest.raises(ValidationException):
            capture_attempt(p, changed, [q2], answers, NOW)
    new = capture_attempt(p, changed, [q2], {"0": 0}, NOW)
    old = p["quiz_history"][0]
    assert new["version_attempt"] == 1 and old["version"] != new["version"]
    assert new["items"][0]["item_id"] == old["items"][0]["item_id"]
    assert new["items"][0]["chosen"] == "sort" and old["items"][0]["chosen"] == "map"


def test_fallback_and_personal_questions_are_bound_to_the_learner():
    extra = {"question": "Transform every value?", "options": ["map", "filter"], "correct_index": 0}
    p = {"extra_quiz_questions": [extra], "quiz_history": [{"score": 50}]}
    attempt = capture_attempt(p, MODULE, [Q, extra], {"0": 1, "1": 1}, NOW)
    assert attempt["score"] == 50 and attempt["version_attempt"] == 1
    review = due_review(p, MODULE, NOW + DAY)
    assert review["answer"] == "map" and not review["alternate"]
    p["extra_quiz_questions"] = []
    assert due_review(p, MODULE, NOW + DAY) is None


@pytest.mark.asyncio
async def test_generated_quiz_requests_a_distinct_follow_up_and_preserves_it():
    import json
    from unittest.mock import AsyncMock
    from services.ai_generation_service import AIGenerationService
    from config import Settings

    service = AIGenerationService(None, Settings(_env_file=None, debug=True))
    service._call_llm = AsyncMock(return_value=json.dumps({"questions": [Q]}))
    quiz = await service._quiz("A filter selects matching entries.", 1)
    prompt, schema = service._call_llm.call_args.args
    assert "different example" in prompt
    assert "review_prompt" in schema and "review_answer" in schema
    assert quiz.questions[0].review_answer == "filter"


@pytest.mark.asyncio
async def test_quiz_repair_allows_room_for_follow_ups_but_still_requires_valid_json():
    import json
    from unittest.mock import AsyncMock
    from services.ai_generation_service import AIGenerationService
    from config import Settings

    service = AIGenerationService(None, Settings(_env_file=None, debug=True))
    service._call_llm = AsyncMock(side_effect=[
        '{"questions":[{"question":"He said "late""}]}',
        json.dumps({"questions": [Q]}),
    ])
    result = await service._quiz("A support ticket arrived late.", 1)
    assert result.questions[0].review_prompt == Q["review_prompt"]
    first, retry = service._call_llm.call_args_list
    assert first.kwargs["max_tokens"] == retry.kwargs["max_tokens"] == 8192
    assert "JSON syntax" in retry.args[0]
    assert 'He said' not in retry.args[0]


def test_blank_follow_up_uses_the_original_prompt_and_answer():
    blank = {**Q, "review_prompt": "  ", "review_answer": "\t"}
    module = {**MODULE, "quiz": {"questions": [blank]}}
    progress = {}
    capture_attempt(progress, module, [blank], {"0": 0}, NOW)
    review = due_review(progress, module, NOW + DAY)
    assert not review["alternate"]
    assert (review["prompt"], review["answer"]) == (Q["question"], "filter")
