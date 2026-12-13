import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../../api/client';
import type { UpdateModuleProgressRequest } from '../../api/progress';
import { useUpdateModuleProgress } from '../../hooks/useProgress';
import type { DueReview } from '../../types';
import { Button } from '../common/Button';
import { Textarea } from '../common/Textarea';

interface ReviewPanelProps {
  review: DueReview;
  onDone: (outcome: 'again' | 'remembered' | 'unavailable') => void;
}

export function ReviewPanel({ review, onDone }: ReviewPanelProps) {
  const [draft, setDraft] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [retry, setRetry] = useState<UpdateModuleProgressRequest>();
  const answerRef = useRef<HTMLDivElement>(null);
  const retryRef = useRef<HTMLButtonElement>(null);
  const submitting = useRef(false);
  const { mutateAsync, isPending } = useUpdateModuleProgress();
  const attempted = Boolean(draft.trim());

  useEffect(() => {
    if (revealed) answerRef.current?.focus();
  }, [revealed]);

  useEffect(() => {
    if (retry && !isPending) retryRef.current?.focus();
  }, [retry, isPending]);

  const save = async (data: UpdateModuleProgressRequest) => {
    if (submitting.current) return;
    submitting.current = true;
    try {
      await mutateAsync({ courseId: review.course_id, moduleId: review.module_id, data });
      onDone(data.recall_outcome === 'again' ? 'again' : 'remembered');
    } catch (error) {
      if (error instanceof ApiError && [403, 404, 409].includes(error.status)) {
        onDone('unavailable');
        return;
      }
      // A response may be lost after the server saved the choice. Replay it unchanged.
      setRetry(data);
      submitting.current = false;
    }
  };

  const record = (outcome: 'remembered' | 'again') =>
    save({
      action: 'recall',
      event_id: crypto.randomUUID(),
      review_id: review.id,
      attempted_before_reveal: attempted,
      recall_outcome: outcome,
    });

  return (
    <section
      className="rounded-2xl border border-indigo-200 bg-white p-5 sm:p-6 [overflow-wrap:anywhere]"
      aria-label="Review from memory"
    >
      <h2 className="font-semibold text-indigo-800">Review from memory</h2>
      <p className="mt-1 text-sm text-gray-600">
        {review.course_title} · {review.module_title}
      </p>
      <p className="mt-4 text-sm text-gray-600">
        {review.alternate
          ? 'Try a new question on a concept you missed.'
          : 'Try this missed question again without the choices.'}
      </p>
      <p className="mt-1 mb-4 text-lg font-medium whitespace-pre-wrap text-gray-900">{review.prompt}</p>

      {!revealed ? (
        <div className="space-y-3">
          <Textarea
            label="Your answer from memory"
            hint="Optional. Your text stays on this page."
            autoComplete="off"
            rows={2}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <Button onClick={() => setRevealed(true)}>Show answer</Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div
            className="grid gap-3 sm:grid-cols-2 scroll-mt-20"
            ref={answerRef}
            tabIndex={-1}
            role="group"
            aria-label="Compare answers"
          >
            {attempted && (
              <div className="rounded-xl bg-gray-50 p-4">
                <h3 className="mb-1 font-semibold">Your answer</h3>
                <p className="whitespace-pre-wrap">{draft}</p>
              </div>
            )}
            <div className={`rounded-xl bg-indigo-50 p-4 ${attempted ? '' : 'sm:col-span-2'}`}>
              <h3 className="mb-1 font-semibold">Suggested answer</h3>
              <p className="whitespace-pre-wrap">{review.answer}</p>
              {review.explanation && (
                <p className="mt-2 whitespace-pre-wrap text-gray-700">{review.explanation}</p>
              )}
            </div>
          </div>
          {retry ? (
            <div className="space-y-2">
              <p role="alert" className="text-red-700">
                Could not confirm your choice. Retry to save it.
              </p>
              <Button ref={retryRef} isLoading={isPending} onClick={() => void save(retry)}>
                Retry save
              </Button>
            </div>
          ) : (
            <>
              <p className="text-sm text-gray-700">
                Rate your own recall. This leaves your quiz score unchanged.
              </p>
              <div className="flex flex-wrap gap-3">
                {attempted && (
                  <Button disabled={isPending} onClick={() => void record('remembered')}>
                    I remembered
                  </Button>
                )}
                <Button
                  variant={attempted ? 'secondary' : 'primary'}
                  disabled={isPending}
                  onClick={() => void record('again')}
                >
                  Practice again
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
