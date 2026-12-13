import { api } from './client';

export type Stage =
  'available' | 'waiting' | 'teaching' | 'due' | 'transfer' | 'recall' | 'submitted' | 'complete';
export type Part = 'transfer' | 'recall';
interface Result {
  at: string;
  assisted: boolean;
  outcome?: 'met' | 'missed' | 'uncertain';
  answer?: string;
  prompt?: string;
  reference?: string;
  reason?: string;
}
export interface Week {
  id: string;
  course_id: string;
  module_id: string;
  title: string;
  stage: Stage;
  baseline: number;
  taught: boolean;
  teaching_started: boolean;
  enrolled_at?: string;
  quiz_at?: string;
  teaching_at?: string;
  due_at?: string;
  started_at?: string;
  results?: Partial<Record<Part, Result>>;
  concept?: string;
  explanation?: string;
  student?: { understanding: string; question: string };
  clarification?: string;
  reference?: string;
  why?: string;
  prompt?: string;
  reflection?: string;
}
export const checkPath = (course: string, module: string) =>
  '/weekly/' + encodeURIComponent(course) + '/' + encodeURIComponent(module);
export const listChecks = () => api.get<Week[]>('/progress/weekly');
export const readCheck = (path: string) => api.get<Week>('/progress' + path);
export const writeCheck = (
  path: string,
  data: { action: string; check_id: string; text?: string; assisted?: boolean },
) => api.post<Week>('/progress' + path, data);
export const dateLabel = (value?: string) =>
  value &&
  new Date(value).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
export const verdict = { met: 'Met the criteria', missed: 'Needs practice', uncertain: 'Inconclusive' };
