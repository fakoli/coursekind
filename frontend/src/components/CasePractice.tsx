import { useState } from 'react';
import type { QuizQuestionData } from '../types';

function Decision({ question, index }: { question: QuizQuestionData; index: number }) {
  const [answer, choose] = useState<number>();
  return (
    <fieldset className="mt-5 space-y-2">
      <legend className="font-medium">{index + 1}. {question.question}</legend>
      {question.options.map((option, i) => (
        <label key={i} className="flex items-baseline gap-3 rounded-lg border p-3 cursor-pointer">
          <input type="radio" name={`case-${index}`} checked={answer === i} onChange={() => choose(i)} />
          {option}
        </label>
      ))}
      <div role="status">
        {answer !== undefined && (
          <p className="py-2">
            <strong>{answer === question.correct_index ? 'Correct.' : `Best answer: ${question.options[question.correct_index]}.`}</strong>{' '}
            {question.explanation}
          </p>
        )}
      </div>
      {answer !== undefined && (
        <button className="text-sm underline" type="button" onClick={() => choose(undefined)}>Try again</button>
      )}
    </fieldset>
  );
}

export function CasePractice({ questions }: { questions: QuizQuestionData[] }) {
  return (
    <section aria-label="Case practice" className="mt-8 border-t pt-6">
      <h2 className="font-semibold text-xl mb-1">Test your reasoning</h2>
      <p className="text-sm">Choose an answer for instant feedback. This practice is ungraded and stays on this page.</p>
      {questions.map((question, i) => <Decision key={i} question={question} index={i} />)}
    </section>
  );
}
