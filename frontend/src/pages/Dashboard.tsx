import { StarterCourses } from '../components/dashboard/StarterCourses';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuthContext } from '../components/common/AuthContext';
import { StreakDisplay } from '../components/dashboard/StreakDisplay';
import { ActionCard } from '../components/dashboard/ActionCard';
import { StatsGrid } from '../components/dashboard/StatsGrid';
import { RecentActivityFeed } from '../components/dashboard/RecentActivityFeed';
import { Button } from '../components/common/Button';
import { WeeklyPanel } from '../components/dashboard/WeeklyPanel';
import { ReviewPanel } from '../components/dashboard/ReviewPanel';
import { NextUpPanel } from '../components/dashboard/NextUpPanel';
import {
  useDashboardStats,
  useRecentActivity,
  useNextUp,
} from '../hooks/useProgress';

const reviewNotice = {
  again: 'Review saved. Come back tomorrow to practice this again.',
  remembered: 'Review saved. Your quiz score stays the same.',
  unavailable: 'This review is no longer available.',
};

export function Dashboard() {
  const { user } = useAuthContext();
  const { data: stats, isLoading: statsLoading } = useDashboardStats();
  const { data: activityData, isLoading: activityLoading } = useRecentActivity(10);
  const {
    data: nextUpData, isFetchedAfterMount,
    isFetching, isError, refetch,
  } = useNextUp(3);
  const [notice, setNotice] = useState<{ id: string; message: string }>();
  const noticeRef = useRef<HTMLParagraphElement>(null);

  // Dashboard queries can stay fresh for five minutes. Confirm current access
  // before redisplaying a review from another visit.
  useEffect(() => {
    if (!isFetchedAfterMount && !isFetching) void refetch({ cancelRefetch: false });
  }, [isFetchedAfterMount, isFetching, refetch]);

  useEffect(() => {
    if (notice) noticeRef.current?.focus();
  }, [notice]);

  const current = isFetchedAfterMount && !isError ? nextUpData : null;
  const review = current?.review;

  if (statsLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header with greeting and streak */}
      <div
        className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-5 sm:p-8"
      >
        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="text-gray-900">
            <h1 className="text-2xl font-bold">
              Welcome back, {user?.name}!
            </h1>
            <p className="mt-2 max-w-lg leading-relaxed text-gray-600">Turn a goal into a course you can keep improving.</p>
            <div className="flex flex-wrap gap-3 mt-4"><Link className="study-action" to="/workspaces">Start with a goal</Link><Link className="inline-flex min-h-11 items-center rounded-xl border border-gray-300 bg-white px-4 py-2 font-medium text-gray-700" to="/courses">Continue studying</Link></div>
          </div>
          <div className="lg:w-80">
            <StreakDisplay
              currentStreak={stats?.current_streak ?? 0}
              longestStreak={stats?.longest_streak ?? 0}
              variant="light"
            />
          </div>
        </div>
      </div>

      <WeeklyPanel />
      {current && <NextUpPanel items={current.items ?? []} />}
      {isError && (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-gray-700">
          Could not load your next lessons or reviews.
          <Button variant="secondary" isLoading={isFetching} onClick={() => void refetch()}>
            Retry loading
          </Button>
        </div>
      )}

      {notice && (
        <p ref={noticeRef} role="status" tabIndex={-1} className="scroll-mt-20 rounded-xl bg-indigo-50 p-4 text-indigo-900">
          {notice.message}
        </p>
      )}
      {review && review.id !== notice?.id && (
        <ReviewPanel
          key={`${user?.id}:${review.id}`}
          review={review}
          onDone={outcome => {
            setNotice({ id: review.id, message: reviewNotice[outcome] });
            if (outcome === 'unavailable') void refetch();
          }}
        />
      )}

      {/* Stats Grid */}
      <StarterCourses />
      {stats && <StatsGrid stats={stats} />}

      {/* Two-column layout: Activity feed and Action cards */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {!activityLoading && (
            <RecentActivityFeed activities={activityData?.activities ?? []} />
          )}
        </div>
        <div className="space-y-4">
          <ActionCard
            type="paths"
            title="Learning Paths"
            description="Follow structured learning journeys"
            href="/paths"
          />
          <ActionCard
            type="study"
            title="Browse Courses"
            description="Explore and study course modules"
            href="/courses?tab=discover"
          />
          <ActionCard
            type="create"
            title="Create Course"
            description="Author your own course content"
            href="/courses/new"
          />
        </div>
      </div>
    </div>
  );
}
