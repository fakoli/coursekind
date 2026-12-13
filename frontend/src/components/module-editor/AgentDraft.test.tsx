import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { AgentDraft } from './AgentDraft';

it('previews a draft, rejects incorrect answer indexes and appends only on request', () => {
  const append = vi.fn();
  render(<AgentDraft title="Queues" disabled={false} append={append}/>);
  const reply = screen.getByLabelText('Agent response');
  const draft = { lesson:'A queue grows.', front:'When?', back:'Arrivals exceed service.',
    question:'What happens?', choices:['Growth','Drain'], answer:3, why:'Extra demand.' };
  fireEvent.change(reply,{target:{value:JSON.stringify(draft)}});
  expect(screen.getByRole('alert')).toBeTruthy();
  fireEvent.change(reply,{target:{value:JSON.stringify({...draft,answer:1,api_key:'ignored'})}});
  expect(append).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Append to draft'));
  expect(append).toHaveBeenCalledWith(draft.lesson,{front:draft.front,back:draft.back},
    { question:draft.question, options:draft.choices, correct_index:0, explanation:draft.why });
  expect(reply).toHaveValue('');
});
