import { useState } from 'react';
import { Button } from '../common/Button';
import type { FlashcardData, QuizQuestionData } from '../../types';

type Draft = {
  lesson: string; front: string; back: string; question: string;
  choices: string[]; answer: number; why: string;
};

function parse(raw: string): Draft | null {
  if (raw.length > 32000) return null;
  try {
    const d = JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, ''));
    const text = (s: unknown) => typeof s === 'string' && s.trim().length > 0;
    if ([d.lesson, d.front, d.back, d.question, d.why].every(text)
      && Array.isArray(d.choices) && d.choices.length >= 2 && d.choices.length <= 6
      && d.choices.every(text) && new Set(d.choices).size === d.choices.length
      && Number.isInteger(d.answer) && d.answer >= 1 && d.answer <= d.choices.length) return d;
  } catch { /* incomplete paste */ }
  return null;
}

export function AgentDraft({ title, disabled, append }: {
  title: string; disabled: boolean;
  append: (lesson: string, card: FlashcardData, quiz: QuizQuestionData) => void;
}) {
  const [raw, setRaw] = useState('');
  const [status, setStatus] = useState('');
  const draft = parse(raw);
  const prompt = [
    'Write a practical lesson about ' + JSON.stringify(title.trim()) + '.',
    'Include a worked example, a common mistake and a new practice scenario. Use no links, images or HTML.',
    'Return exactly one JSON object with these fields. Use a 1-based answer number.',
    '{"lesson":"Markdown","front":"Recall prompt","back":"Answer","question":"New scenario","choices":["A","B","C"],"answer":1,"why":"Explain the reasoning"}',
  ].join('\n');
  return <details className="rounded-xl border border-gray-200 bg-white p-4 text-sm">
    <summary className="cursor-pointer font-medium text-indigo-800">Bring your own agent</summary>
    <div className="mt-4 space-y-3">
      <p>Use your signed-in Claude, Codex or Antigravity app. Check its plan and extra usage settings first.
        Only the title and instructions below are copied. CourseKind sends nothing to the agent.</p>
      <textarea aria-label="Lesson prompt" className="w-full rounded-lg border p-3" rows={5} readOnly value={prompt} />
      <Button size="sm" variant="secondary" disabled={!title.trim()} onClick={async () => {
        try { await navigator.clipboard.writeText(prompt); setStatus('Prompt copied. Paste it into your agent.'); }
        catch { setStatus('Select the prompt and copy it manually.'); }
      }}>Copy lesson prompt</Button>
      <p role="status">{status}</p>
      <label className="block font-medium">Agent response
        <textarea className="mt-1 w-full rounded-lg border p-3 font-mono text-xs" rows={4}
          placeholder="Paste the JSON reply here" value={raw}
          onChange={e => { setRaw(e.target.value); setStatus(''); }} />
      </label>
      {raw && !draft && <p role="alert">Check the JSON fields, choices and answer number. Limit the reply to 32,000 characters.</p>}
      {draft && <div className="space-y-3 break-words rounded-xl bg-gray-50 p-4">
        <h3 className="font-semibold">Review before adding</h3>
        <p className="whitespace-pre-wrap">{draft.lesson}</p>
        <p><strong>{draft.front}</strong> {draft.back}</p>
        <p>{draft.question}</p>
        <ol className="list-decimal pl-5">{draft.choices.map((choice, i) =>
          <li key={i}>{choice}{i+1 === draft.answer && ' (correct)'}</li>)}</ol>
        <p>{draft.why}</p>
        <p>Check the facts and Markdown. This appends one lesson section, one card and one quiz question.
          Review your changes before saving.</p>
        <Button disabled={disabled} onClick={() => {
          append(draft.lesson, { front: draft.front, back: draft.back }, {
            question:draft.question, options:draft.choices, correct_index:draft.answer-1, explanation:draft.why,
          });
          setRaw(''); setStatus('Added to the editor. Save when ready.');
        }}>Append to draft</Button>
      </div>}
    </div>
  </details>;
}
