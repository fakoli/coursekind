from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, StrictBool, model_validator

Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4000)]


class Step(BaseModel):
    model_config = ConfigDict(extra="forbid")
    check_id: str = Field(min_length=1, max_length=128)
    action: Literal["enroll", "teach", "clarify", "start", "transfer", "recall", "grade", "reflect"]
    text: Text | None = None
    assisted: StrictBool | None = None

    @model_validator(mode="after")
    def check_payload(self):
        attempt = self.action in ("transfer", "recall")
        writing = attempt or self.action in ("teach", "clarify", "reflect")
        if writing != (self.text is not None) or attempt != (self.assisted is not None):
            raise ValueError("Provide an answer and declare any help for each assessment.")
        return self


class Inference(BaseModel):
    request_id: str
    step: Step


class Student(BaseModel):
    understanding: Text
    question: Text


class Exercise(BaseModel):
    transfer: Text
    transfer_key: Text
    recall: Text
    recall_key: Text


class Assessment(BaseModel):
    outcome: Literal["met", "missed", "uncertain"]
    reason: Text


class Feedback(BaseModel):
    transfer: Assessment
    recall: Assessment
