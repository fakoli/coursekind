import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { CasePractice } from './CasePractice';

it('keeps ungraded attempts separate and reveals reasoning after each choice', () => {
  const first = { question: 'Net demand?', options: ['2', '4'], correct_index: 0, explanation: '4 minus 2.' };
  render(<CasePractice questions={[first, { ...first, question: 'And now?', options: ['3', '5'], explanation: '6 minus 3.' }]} />);
  expect(screen.queryByText(/4 minus/)).toBeNull();
  fireEvent.click(screen.getByLabelText('4'));
  expect(screen.getByText('Best answer: 2.')).toBeVisible();
  expect(screen.getByText(/4 minus/)).toBeVisible();
  expect(screen.queryByText(/6 minus/)).toBeNull();
  fireEvent.click(screen.getByText('Try again'));
  expect(screen.queryByText(/4 minus/)).toBeNull();
  fireEvent.click(screen.getByLabelText('2'));
  fireEvent.click(screen.getByLabelText('3'));
  expect(screen.getAllByText('Correct.')).toHaveLength(2);
});
