import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { executeCode } from '../../services/codeExecution';
import { CodeSandbox } from './CodeSandbox';
import { SandboxTab } from './SandboxTab';

vi.mock('../../services/codeExecution', async importOriginal => ({
  ...await importOriginal<typeof import('../../services/codeExecution')>(),
  executeCode: vi.fn(),
}));

const sandbox = { language: 'javascript' as const, starter_code: 'console.log(2+3)' };
const run = () => fireEvent.click(screen.getByRole('button', { name: 'Run Code' }));
const success = { success: true, output: '5', executionTime: 1 };

beforeEach(() => {
  vi.mocked(executeCode).mockReset().mockResolvedValue(success);
});

it('keeps first-run output when saved practice code arrives from progress', async () => {
  const onExecuted = vi.fn();
  const { rerender } = render(<CodeSandbox sandbox={sandbox} onExecuted={onExecuted} />);
  run();
  await screen.findByText('5');
  rerender(<CodeSandbox sandbox={sandbox} savedCode={sandbox.starter_code} />);
  await waitFor(() => expect(screen.getByText('5')).toBeInTheDocument());
  expect(screen.getByRole('status')).toHaveTextContent(/no expected output/i);
  expect(onExecuted.mock.calls[0][1].output_matches).toBeUndefined();
});

it('stores a multiline output check independently of the optional solution and lets the author remove it', async () => {
  const change = vi.fn();
  const { rerender } = render(<SandboxTab sandbox={sandbox} onChange={change} />);
  const field = screen.getByLabelText(/expected output/i);
  const updated = { ...sandbox, expected_output: '5\n6' };
  fireEvent.change(field, { target: { value: updated.expected_output } });
  expect(change).toHaveBeenCalledWith(updated);
  rerender(<SandboxTab sandbox={updated} onChange={change} />);
  fireEvent.click(screen.getAllByRole('button', { name: 'Test' })[0]);
  expect(await screen.findByRole('status')).toHaveTextContent(/doesn’t match/i);
  fireEvent.change(field, { target: { value: '' } });
  expect(change.mock.lastCall?.[0].expected_output).toBeFalsy();
  rerender(<SandboxTab sandbox={sandbox} onChange={change} />);
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});

it('separates execution success from wrong output and never runs solution code for comparison', async () => {
  const onExecuted = vi.fn();
  const onSolutionRevealed = vi.fn();
  const checked = { ...sandbox, expected_output: '6', solution_code: 'console.log(6)' };
  render(<CodeSandbox sandbox={checked} onExecuted={onExecuted} onSolutionRevealed={onSolutionRevealed} />);
  expect(screen.queryByText('6')).not.toBeInTheDocument();
  run();
  const feedback = await screen.findByRole('status');
  expect(feedback).toHaveTextContent(/doesn’t match/i);
  expect(feedback).toHaveTextContent('6');
  expect(screen.getByText('5')).toBeInTheDocument();
  expect(onExecuted).toHaveBeenCalledWith(sandbox.starter_code, {
    ...success, output_matches: false, solution_seen: false,
  });
  expect(executeCode).toHaveBeenCalledTimes(1);

  fireEvent.click(screen.getByRole('button', { name: 'Solution Show' }));
  fireEvent.click(screen.getByRole('button', { name: 'Solution Hide' }));
  expect(onSolutionRevealed).toHaveBeenCalledTimes(1);
  fireEvent.change(screen.getByLabelText('Practice code'), { target: { value: 'console.log(6)' } });
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
  expect(screen.queryByText('5')).not.toBeInTheDocument();
  vi.mocked(executeCode).mockResolvedValueOnce({ ...success, output: '6' });
  run();
  expect(await screen.findByRole('status')).toHaveTextContent(/output matches/i);
  expect(onExecuted.mock.lastCall?.[1]).toMatchObject({ output_matches: true, solution_seen: true });
  fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});

it.each([
  ['first\r\n  second\n', true],
  ['first\nsecond', false],
  ['first\n  second ', false],
])('compares line endings while preserving spaces in %j', async (output, matches) => {
  const onExecuted = vi.fn();
  vi.mocked(executeCode).mockResolvedValueOnce({ ...success, output });
  render(<CodeSandbox sandbox={{ ...sandbox, expected_output: 'first\n  second' }} onExecuted={onExecuted} solutionSeen />);
  run();
  await waitFor(() => expect(onExecuted).toHaveBeenCalledTimes(1));
  expect(onExecuted.mock.lastCall?.[1]).toMatchObject({ output_matches: matches, solution_seen: true });
});

it('never marks errors, truncated output or placeholder text as matching', async () => {
  const onExecuted = vi.fn();
  const checked = { ...sandbox, expected_output: '(No output)' };
  render(<CodeSandbox sandbox={checked} onExecuted={onExecuted} />);
  vi.mocked(executeCode)
    .mockResolvedValueOnce({ ...success, output: '(No output)', success: false, error: 'Syntax error' })
    .mockResolvedValueOnce({ ...success, output: '(No output)', outputState: 'truncated' })
    .mockResolvedValueOnce({ ...success, output: '(No output)', outputState: 'empty' });
  run();
  expect(await screen.findByText('Error: Syntax error')).toBeVisible();
  expect(onExecuted.mock.lastCall?.[1].output_matches).toBeUndefined();
  run();
  expect(await screen.findByRole('status')).toHaveTextContent(/truncated/i);
  expect(onExecuted.mock.lastCall?.[1].output_matches).toBeUndefined();
  run();
  await waitFor(() => expect(onExecuted).toHaveBeenCalledTimes(3));
  expect(onExecuted.mock.lastCall?.[1].output_matches).toBe(false);
});

it('locks edits and reset until a slow run finishes saving its result', async () => {
  let resolveRun!: (value: typeof success) => void;
  let resolveSave!: () => void;
  vi.mocked(executeCode).mockReturnValueOnce(new Promise(resolve => { resolveRun = resolve; }));
  const saving = new Promise<void>(resolve => { resolveSave = resolve; });
  const onExecuted = vi.fn(() => saving);
  render(<CodeSandbox sandbox={sandbox} onExecuted={onExecuted} />);
  run();
  const code = screen.getByLabelText('Practice code');
  const reset = screen.getByRole('button', { name: 'Reset' });
  expect(code).toBeDisabled();
  expect(reset).toBeDisabled();
  resolveRun(success);
  await waitFor(() => expect(onExecuted).toHaveBeenCalledOnce());
  expect(code).toBeDisabled();
  expect(reset).toBeDisabled();
  resolveSave();
  await waitFor(() => expect(code).toBeEnabled());
  expect(reset).toBeEnabled();
});
