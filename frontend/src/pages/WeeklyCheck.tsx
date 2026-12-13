import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, BookOpen, CheckCircle2 } from 'lucide-react';
import { Button } from '../components/common/Button';
import { Textarea } from '../components/common/Textarea';
import { useAuthContext } from '../components/common/AuthContext';
import { ApiError } from '../api/client';
import { checkPath, dateLabel, readCheck, verdict, writeCheck, type Week } from '../api/weekly';

const steps = {
  available: ['Set a one-week check', 'enroll', 'Schedule my check'],
  waiting: ['Teach the AI', 'teach', 'Ask my student'],
  teaching: ['Clear up the confusion', 'clarify', 'Save clarification'],
  due: ['Ready for a fresh problem?', 'start', 'Start my check'],
  transfer: ['Apply what you learned', 'transfer', 'Lock solution'],
  recall: ['Explain from memory', 'recall', 'Lock explanation'],
  submitted: ['Both answers are saved', 'grade', 'Get feedback'],
  complete: ['Your one-week results', 'reflect', 'Save correction'],
} as const;

export function WeeklyCheck() {
  const { user } = useAuthContext();
  const { courseId = '', moduleId = '' } = useParams();
  const path = checkPath(courseId, moduleId);
  return <CheckSession key={JSON.stringify([user?.id, path])} path={path} userId={user?.id} />;
}

function needsRevalidation(error: unknown) {
  return error instanceof ApiError && [401, 403, 404, 409].includes(error.status);
}

function CheckSession({ path, userId }: { path: string; userId?: string }) {
  // Never display another visit's cached work, even when re-entry fails offline.
  const [visit] = useState(() => crypto.randomUUID());
  const key = ['weekly', userId, path, visit];
  const client = useQueryClient();
  const query = useQuery({
    queryKey: key,
    gcTime: 0,
    queryFn: async () => {
      try {
        return await readCheck(path);
      } catch (error) {
        // Clear restricted data. Only transient failures may keep this visit's form.
        if (needsRevalidation(error)) return null;
        throw error;
      }
    },
    refetchOnWindowFocus: 'always',
    refetchOnMount: 'always',
    staleTime: 0,
    retry: false,
  });
  const { data: item, refetch } = query;
  const transient = !!item && query.isError;
  useEffect(() => {
    if (!item?.due_at || !['waiting', 'teaching'].includes(item.stage)) return;
    const delay = Date.parse(item.due_at) - Date.now();
    if (delay <= 0) return;
    const timer = setTimeout(() => void refetch(), delay + 500);
    return () => clearTimeout(timer);
  }, [item, refetch]);
  return (
    <div className="max-w-2xl mx-auto space-y-5 [overflow-wrap:anywhere]">
      <Link className="inline-flex min-h-11 items-center gap-2 text-indigo-700 font-medium" to="/">
        <ArrowLeft size={18} />
        Back to dashboard
      </Link>
      {transient && (
        <p role="status">
          Could not refresh. Your draft is still here.{' '}
          <button className="text-indigo-700 underline" onClick={() => void refetch()}>
            Try refresh
          </button>
        </p>
      )}
      {item === null || (query.isError && !transient) ? (
        <div role="alert">
          This check could not be opened. Check course access and take the current quiz first.{' '}
          <Button variant="secondary" onClick={() => void refetch()}>
            Refresh
          </Button>
        </div>
      ) : !item || !query.isFetchedAfterMount ? (
        <p role="status">Opening your check…</p>
      ) : (
        <CheckStep
          key={[userId, item.id, item.stage, item.taught, item.reflection].join(':')}
          item={item}
          save={async (data) => {
            const updated = await writeCheck(path, data);
            await client.cancelQueries({ queryKey: key });
            client.setQueryData(key, updated);
            void client.invalidateQueries({ queryKey: ['progress'] });
          }}
          revalidate={() => {
            void client.resetQueries({ queryKey: key, exact: true });
            void client.invalidateQueries({ queryKey: ['progress'] });
          }}
        />
      )}
    </div>
  );
}

function CheckStep({
  item,
  save,
  revalidate,
}: {
  item: Week;
  save: (data: Parameters<typeof writeCheck>[1]) => Promise<void>;
  revalidate: () => void;
}) {
  const stage = item.stage;
  const [title, action, label] = steps[stage];
  const [text, setText] = useState('');
  const [help, setHelp] = useState<boolean>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  const assessment = stage === 'transfer' || stage === 'recall';
  const writing = assessment || stage === 'teaching' || stage === 'waiting' || stage === 'complete';
  const ai = stage === 'due' || stage === 'submitted' || stage === 'waiting';
  const finished = (stage === 'waiting' && item.taught) || (stage === 'complete' && item.reflection);
  const personalPrompt =
    stage === 'transfer'
      ? 'Your solution'
      : stage === 'recall'
        ? 'Your explanation'
        : stage === 'waiting'
          ? 'Explain it to a beginner'
          : stage === 'teaching'
            ? 'What would you clarify?'
            : 'Your correction after feedback';
  async function submit() {
    setPending(true);
    setError('');
    try {
      await save({
        check_id: item.id,
        action,
        ...(writing ? { text: text.trim() } : {}),
        ...(assessment ? { assisted: help } : {}),
      });
    } catch (e) {
      if (needsRevalidation(e)) {
        revalidate();
        return;
      }
      setError(
        e instanceof ApiError && e.status === 402
          ? 'Check your available credits in Settings.'
          : 'Could not confirm this step. Your draft is still here. Try again with the same answer.',
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="rounded-2xl bg-white border border-gray-200">
      <header className="p-5 sm:p-7 bg-indigo-50 rounded-t-2xl border-b border-indigo-100">
        <div className="flex items-center gap-2 text-sm text-indigo-800 font-medium">
          <BookOpen size={18} />
          {assessment
            ? stage === 'transfer'
              ? 'One-week check · 1 of 2'
              : 'One-week check · 2 of 2'
            : 'One-week check · ' + item.title}
        </div>
        <h1 ref={heading} tabIndex={-1} className="mt-2 text-2xl font-bold text-gray-900 outline-none">
          {item.taught && stage === 'waiting' ? 'Teaching complete' : title}
        </h1>
        {item.due_at && ['waiting', 'teaching'].includes(stage) && (
          <p className="mt-2 text-sm text-indigo-900">
            Scheduled for {dateLabel(item.due_at)} · Return from your dashboard.
          </p>
        )}
      </header>
      <div className="space-y-5 p-5 sm:p-7 text-gray-800">
        {stage === 'available' && (
          <>
            <p>
              In seven days, try a new problem before you revisit this lesson. Then explain the idea from
              memory. Your first answers stay separate from your quiz score.
            </p>
            <p>
              You can practice now by teaching an AI student, or just schedule the check. Your next-day review
              stays available.
            </p>
            <p className="text-sm text-gray-600">
              This is optional. CourseKind saves your responses privately. The selected AI provider receives
              the quiz material to create a problem and your answers to assess them. Each AI step costs 1
              Anvil credit or uses your own provider’s billing. Scheduling is free.
            </p>
          </>
        )}
        {stage === 'waiting' && !item.taught && (
          <p>
            Try without notes. Explain the rule in your own words, give an example and say why it works. The
            AI will play a beginner who may misunderstand you.
          </p>
        )}
        {stage === 'teaching' && (
          <p>
            Read the student’s interpretation carefully. Correct a mistake or add an example that answers the
            question.
          </p>
        )}
        {item.concept && <p className="font-semibold whitespace-pre-wrap">{item.concept}</p>}
        {item.explanation && (
          <details>
            <summary className="cursor-pointer text-indigo-700 font-medium">Your first explanation</summary>
            <p className="whitespace-pre-wrap mt-2">{item.explanation}</p>
          </details>
        )}
        {item.student && (
          <div className="rounded-xl bg-gray-50 border border-gray-200 p-4 space-y-2">
            <h2 className="font-semibold">AI student · may be mistaken</h2>
            <p>{item.student.understanding}</p>
            <p className="font-medium">{item.student.question}</p>
          </div>
        )}
        {item.clarification && (
          <>
            <p className="whitespace-pre-wrap">{item.clarification}</p>
            <div className="border-l-4 border-indigo-300 pl-4">
              <h2 className="font-semibold">Compare with the lesson</h2>
              <p>{item.reference}</p>
              <p>{item.why}</p>
            </div>
          </>
        )}
        {stage === 'due' && (
          <p>
            Leave the lesson closed. Try a new situation, then explain what you remember. No hints or feedback
            appear until you lock both answers. Report any help honestly, including notes or a review just
            before this check.
          </p>
        )}
        {assessment && (
          <>
            <p className="text-lg font-medium whitespace-pre-wrap">{item.prompt}</p>
            <p className="text-sm text-gray-600">
              Work from memory. Locking saves this answer permanently. You can add a separate correction after
              feedback.
            </p>
          </>
        )}
        {stage === 'submitted' && (
          <p>
            Your first answers are locked. Request a separate AI assessment of application and recall. You can
            also return later from the dashboard.
          </p>
        )}
        {stage === 'complete' && <Results item={item} />}
        {writing && !finished && (
          <Textarea
            label={personalPrompt}
            rows={5}
            maxLength={4000}
            disabled={pending}
            value={text}
            onChange={(e) => setText(e.target.value)}
            autoComplete="off"
            hint="Saved when submitted. Leave out personal or sensitive information."
          />
        )}
        {assessment && (
          <fieldset disabled={pending}>
            <legend className="font-medium">What did you use for this answer?</legend>
            {['I worked independently', 'I used help, notes or a recent review'].map((choice, i) => (
              <label className="flex items-center gap-3 min-h-11" key={choice}>
                <input
                  type="radio"
                  name="help"
                  checked={help === Boolean(i)}
                  onChange={() => setHelp(Boolean(i))}
                />
                {choice}
              </label>
            ))}
          </fieldset>
        )}
        {ai && !finished && (
          <p className="text-sm text-gray-600">
            Uses your selected AI provider · 1 Anvil credit or your provider’s billing.{' '}
            {stage === 'waiting'
              ? 'Your explanation is shared with that provider.'
              : stage === 'submitted'
                ? 'Both responses are sent for assessment.'
                : 'The provider receives the quiz material.'}
          </p>
        )}
        {error && (
          <p role="alert" className="text-red-800">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-4 items-center">
          {!finished && (
            <Button
              isLoading={pending}
              disabled={(writing && !text.trim()) || (assessment && help === undefined)}
              onClick={() => void submit()}
            >
              {label}
            </Button>
          )}
          {['waiting', 'teaching', 'complete'].includes(stage) && (
            <Link to="/" className="text-indigo-700 font-medium py-2">
              {stage === 'waiting' && !item.taught ? 'Skip teaching for now' : 'Return to dashboard'}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

function Results({ item }: { item: Week }) {
  return (
    <>
      <p>
        First quiz score {item.baseline}% on {dateLabel(item.quiz_at)} ·{' '}
        {item.taught ? 'Taught the AI' : item.teaching_started ? 'Started teaching' : 'Skipped teaching'}
        {item.teaching_at && ' on ' + dateLabel(item.teaching_at)}
      </p>
      <p>
        Scheduled {dateLabel(item.enrolled_at)} · Check started {dateLabel(item.started_at)}
      </p>
      <p className="text-sm text-gray-600">
        AI feedback can be wrong. Compare your work with each reference. This does not change your grade.
      </p>
      {(['transfer', 'recall'] as const).map((key) => {
        const result = item.results?.[key];
        if (!result?.outcome) return null;
        return (
          <article key={key} className="rounded-xl border border-gray-200 p-4 space-y-2 whitespace-pre-wrap">
            <h2 className="font-semibold text-lg">
              {key === 'transfer' ? 'Application' : 'Recall'} · {verdict[result.outcome]}
            </h2>
            <p className="text-gray-600 text-sm">
              {result.assisted ? 'With help' : 'Independent · self-reported'} · {dateLabel(result.at)}
            </p>
            <p>{result.prompt}</p>
            <p>
              <strong>First answer</strong>
              <br />
              {result.answer}
            </p>
            <p className="bg-indigo-50 p-3 rounded-lg">{result.reason}</p>
            <details>
              <summary className="cursor-pointer font-medium text-indigo-700">Compare with reference</summary>
              <p>{result.reference}</p>
            </details>
          </article>
        );
      })}
      {item.reflection && (
        <div>
          <h2 className="flex items-center gap-2 font-semibold">
            <CheckCircle2 size={18} />
            Correction saved separately
          </h2>
          <p className="whitespace-pre-wrap">{item.reflection}</p>
        </div>
      )}
    </>
  );
}
