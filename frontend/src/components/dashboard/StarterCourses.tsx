import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  AudioLines,
  Gauge,
  ChartNoAxesCombined,
  Users,
  Activity,
  BookOpen,
} from 'lucide-react';
import { useDiscoverCourses } from '../../hooks/useCourses';

const icons: Record<string, typeof BookOpen> = {
  Speech: AudioLines,
  'AI systems': Gauge,
  Evaluation: ChartNoAxesCombined,
  Leadership: Users,
  Reliability: Activity,
};

export function StarterCourses() {
  const { data } = useDiscoverCourses({ author_id: 'coursekind-studio', sort: 'alphabetical' });
  const courses = data?.courses?.filter(
    (c) => c.author_id === 'coursekind-studio' && c.visibility === 'public' && c.module_count > 0,
  );
  if (!courses?.length) return null;
  return (
    <section aria-labelledby="studio-title" className="space-y-3">
      <div>
        <h2 id="studio-title" className="text-xl font-bold text-gray-900">
          Engineering interview practice
        </h2>
        <p className="mt-1 text-gray-600">
          Work through a decision, explain it to an AI student and try a new problem next week.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {courses.map((course) => {
          const topic = course.tags?.find((tag) => tag !== 'starter') ?? 'Practice';
          const Icon = icons[topic] ?? BookOpen;
          return (
            <Link
              key={course.id}
              to={'/courses/' + course.id}
              className="group flex flex-col gap-2 rounded-2xl border border-gray-200 bg-white p-5 transition-colors hover:border-indigo-400 focus-visible:outline-indigo-600"
            >
              <div className="flex items-center gap-2 text-indigo-700 text-sm font-medium">
                <Icon size={18} aria-hidden="true" />
                {course.module_count} lessons · {course.difficulty}
                <ArrowUpRight className="ml-auto" size={18} aria-hidden="true" />
              </div>
              <h3 className="font-semibold text-lg text-gray-900 group-hover:text-indigo-700">
                {course.title}
              </h3>
              <p className="text-sm leading-relaxed text-gray-600">{course.description}</p>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
