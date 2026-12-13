import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { CalendarCheck } from 'lucide-react';
import { useAuthContext } from '../common/AuthContext';
import { checkPath, dateLabel, listChecks, type Part, type Week } from '../../api/weekly';

const priority = {
  due: 0,
  transfer: 0,
  recall: 0,
  submitted: 1,
  teaching: 2,
  waiting: 2,
  complete: 3,
  available: 4,
};
const labels = {
  due: 'Start one-week check',
  transfer: 'Resume problem',
  recall: 'Finish recall',
  submitted: 'Get feedback',
  teaching: 'Answer your student',
  waiting: 'Teach the AI',
  complete: 'View results',
  available: 'Schedule',
};

function Outcomes({ weeks, part }: { weeks: Week[]; part: Part }) {
  const attempts = weeks.flatMap((w) => w.results?.[part] ?? []);
  const independent = attempts.filter((a) => !a.assisted);
  const met = independent.filter((a) => a.outcome === 'met').length;
  const uncertain = independent.filter((a) => a.outcome === 'uncertain').length;
  const pending = independent.filter((a) => !a.outcome).length;
  return (
    <div className="rounded-xl bg-indigo-50 p-4">
      <h3 className="font-semibold">{part === 'transfer' ? 'Application' : 'Recall'}</h3>
      <p>
        {met} of {independent.length} independent answers met criteria
      </p>
      <p className="mt-1 text-sm text-gray-700">
        {uncertain} inconclusive · {pending} awaiting feedback · {attempts.length - independent.length} with
        help · {weeks.length - attempts.length} unanswered
      </p>
    </div>
  );
}

export function WeeklyPanel() {
  const { user } = useAuthContext();
  const client = useQueryClient();
  const { data, isError, isFetchedAfterMount, refetch } = useQuery({
    queryKey: ['progress', 'weekly', user?.id],
    queryFn: listChecks,
    staleTime: 0,
    refetchOnMount: 'always',
    retry: false,
  });
  useEffect(() => {
    const next = data?.find((w) => priority[w.stage] === 2);
    if (!next?.due_at) return;
    const delay = Date.parse(next.due_at) - Date.now();
    if (delay <= 0) return;
    const timer = setTimeout(() => void client.invalidateQueries({ queryKey: ['progress'] }), delay + 500);
    return () => clearTimeout(timer);
  }, [client, data]);
  if (isError)
    return (
      <p role="status">
        Could not load one-week checks.{' '}
        <button className="text-indigo-700 underline" onClick={() => void refetch()}>
          Retry checks
        </button>
      </p>
    );
  if (!isFetchedAfterMount || !data?.length) return null;
  const sorted = [...data].sort((a, b) => priority[a.stage] - priority[b.stage]);
  const due = sorted.filter((w) => priority[w.stage] !== 2);
  const returned = due.filter((w) => w.started_at).length;
  return (
    <section
      aria-label="One-week checks"
      className="rounded-2xl bg-white border border-indigo-200 p-5 sm:p-6 space-y-4 [overflow-wrap:anywhere]"
    >
      <h2 className="flex items-center gap-2 text-xl font-bold text-gray-900">
        <CalendarCheck className="text-indigo-600" size={22} /> One-week checks
      </h2>
      {sorted.some((w) => priority[w.stage] === 0) && (
        <p>Try the new problem before opening your lesson or review.</p>
      )}
      <ul className="divide-y divide-gray-100">
        {sorted.map((w) => (
          <li key={w.id} className="flex flex-col sm:flex-row sm:items-center justify-between py-3 gap-3">
            <div>
              <h3 className="font-semibold">{w.title}</h3>
              <p className="text-sm text-gray-600">
                {w.started_at && w.enrolled_at
                  ? 'Started ' +
                    Math.floor((Date.parse(w.started_at) - Date.parse(w.enrolled_at)) / 86400000) +
                    ' days after scheduling'
                  : 'Due ' + dateLabel(w.due_at)}{' '}
                ·{' '}
                {w.taught
                  ? 'Taught the AI'
                  : w.teaching_started
                    ? 'Teaching started'
                    : priority[w.stage] === 2
                      ? 'Teaching optional'
                      : 'Skipped teaching'}
              </p>
            </div>
            <Link
              className={
                priority[w.stage] === 0
                  ? 'study-action'
                  : 'inline-flex items-center min-h-11 font-semibold text-indigo-700 hover:underline'
              }
              to={checkPath(w.course_id, w.module_id)}
            >
              {w.taught && w.stage === 'waiting' ? 'Review teaching' : labels[w.stage]}
            </Link>
          </li>
        ))}
      </ul>
      {due.length > 0 && (
        <details>
          <summary className="cursor-pointer text-indigo-700 font-semibold">
            Your progress · {returned} of {due.length} due checks started
          </summary>
          <p className="my-3 text-sm text-gray-700">
            First answers only. Independence is self-reported. AI feedback can be wrong. Upcoming checks are
            excluded.
          </p>
          <div className="grid sm:grid-cols-2 gap-3">
            <Outcomes weeks={due} part="transfer" />
            <Outcomes weeks={due} part="recall" />
          </div>
        </details>
      )}
    </section>
  );
}
