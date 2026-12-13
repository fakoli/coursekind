"""Versioned evidence for quizzes and optional, ungraded delayed recall."""

import hashlib
import json
from datetime import datetime, timedelta
from uuid import uuid4

from exceptions import ConflictException, ValidationException

# A pilot interval, independent of streaks, retries and course completion.
REVIEW_DELAY = timedelta(days=1)


def _digest(value) -> str:
    return hashlib.sha256(json.dumps(value, sort_keys=True).encode()).hexdigest()


def _questions(progress, module):
    return [
        *((module.get("quiz") or {}).get("questions") or []),
        *progress.get("extra_quiz_questions", []),
    ]


def _version(question):
    # Added optional fields should not invalidate earlier versions when absent.
    return _digest({k: v for k, v in question.items() if v is not None})


def _identity(module, question):
    objective = question.get("objective") or ""
    objective_id = _digest([module["id"], objective.strip()])
    return objective_id, _digest([objective_id, question["question"].strip()])


def capture_attempt(progress, module, snapshot, answers, now):
    """Grade the exact set shown, including personal extensions, on the server."""
    questions = _questions(progress, module)
    versions = [_version(q) for q in questions]
    if not questions or versions != [_version(q) for q in snapshot]:
        raise ConflictException("This quiz changed. Reload before submitting.")
    if set(answers) != {str(i) for i in range(len(questions))}:
        raise ValidationException("Answer every quiz question.")
    version = _digest(versions)
    items = []
    for i, question in enumerate(questions):
        answer, key, options = answers[str(i)], question["correct_index"], question["options"]
        if not 0 <= answer < len(options) or not 0 <= key < len(options):
            raise ValidationException("Invalid quiz option.")
        objective_id, item_id = _identity(module, question)
        items.append(
            {
                "item_id": item_id,
                "objective_id": objective_id,
                "item_version": versions[i],
                "question": question["question"],
                "chosen": options[answer],
                "correct": options[key],
                "matched": answer == key,
            }
        )

    queue = progress.setdefault("pending_reviews", {})
    for item in items:
        # A perfect immediate retry doesn't erase the opportunity for delayed practice.
        if not item["matched"] and item["item_version"] not in queue:
            queue[item["item_version"]] = _schedule(now)
    correct = sum(item["matched"] for item in items)
    return {
        "version": version,
        "course_question_count": len((module.get("quiz") or {}).get("questions") or []),
        "version_attempt": 1
        + sum(h.get("version") == version for h in progress.get("quiz_history", [])),
        "score": (correct * 200 + len(items)) // (2 * len(items)),
        "items": items,
    }


def _schedule(now):
    return {"id": str(uuid4()), "due_at": (now + REVIEW_DELAY).isoformat()}


def due_review(progress, module, now, review_id=None):
    """Resolve only current questions from an already-authorized module."""
    queue = progress.get("pending_reviews", {})
    if not queue:
        return None
    current = {_version(q): q for q in _questions(progress, module)}
    for version, slot in sorted(queue.items(), key=lambda pair: pair[1]["due_at"]):
        if review_id and slot["id"] != review_id:
            continue
        question = current.get(version)
        if not question or datetime.fromisoformat(slot["due_at"]) > now:
            continue
        alternate = all(
            (question.get(field) or "").strip() for field in ("review_prompt", "review_answer")
        )
        return {
            **slot,
            "item_version": version,
            "module_id": module["id"],
            "module_title": module["title"],
            "course_id": module["course_id"],
            "alternate": alternate,
            "prompt": question["review_prompt"] if alternate else question["question"],
            "answer": question["review_answer"]
            if alternate
            else question["options"][question["correct_index"]],
            "explanation": None if alternate else question.get("explanation"),
        }
    return None


def record_recall(progress, module, review_id, outcome, attempted, now):
    if not review_id or outcome not in ("again", "remembered") or attempted is None:
        raise ValidationException("Choose a review result.")
    if outcome == "remembered" and not attempted:
        raise ValidationException("Try the prompt before reporting recall.")
    review = due_review(progress, module, now, review_id)
    if review is None:
        raise ConflictException("This review changed. Refresh your dashboard.")
    version = review["item_version"]
    queue = progress["pending_reviews"]
    del queue[version]
    if outcome == "again":
        queue[version] = _schedule(now)
    evidence = {
        "id": review_id,
        "item_version": version,
        "outcome": outcome,
        "attempted_before_reveal": attempted,
        "alternate": review["alternate"],
        "due_at": review["due_at"],
        "created_at": now.isoformat(),
    }
    progress.setdefault("recall_history", []).append(evidence)
    return evidence
