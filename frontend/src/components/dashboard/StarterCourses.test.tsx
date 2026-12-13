import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { StarterCourses } from './StarterCourses';

const courses = vi.hoisted(() => vi.fn());
vi.mock('../../hooks/useCourses', () => ({ useDiscoverCourses: courses }));
afterEach(cleanup);

it('links to published studio lessons and ignores lookalike tags', () => {
  const real = {
    id: 'abc',
    author_id: 'coursekind-studio',
    title: 'Speech Lab',
    module_count: 4,
    visibility: 'public',
  };
  courses.mockReturnValue({
    data: {
      courses: [real, { ...real, id: 'x', author_id: 'other' }, { ...real, id: 'y', visibility: 'private' }],
    },
  });
  render(
    <MemoryRouter>
      <StarterCourses />
    </MemoryRouter>,
  );
  expect(screen.getAllByRole('link')).toHaveLength(1);
  expect(screen.getByRole('link', { name: /Speech Lab/ })).toHaveAttribute('href', '/courses/abc');
});
it('keeps an unseeded dashboard usable', () => {
  courses.mockReturnValue({ data: { courses: [] } });
  render(
    <MemoryRouter>
      <StarterCourses />
    </MemoryRouter>,
  );
  expect(screen.queryByRole('region')).toBeNull();
});
