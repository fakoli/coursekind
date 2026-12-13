import { Textarea } from '../common/Textarea';

interface RecallPromptProps {
  revealed: boolean;
  guess: string;
  onChange: (text: string) => void;
}

export function RecallPrompt({ revealed, guess, onChange }: RecallPromptProps) {
  return (
    <div className="w-full max-w-2xl rounded-xl bg-indigo-50 p-4 text-sm text-indigo-950">
      {revealed ? (
        guess.trim() ? (
          <>
            <p className="font-semibold">Your answer</p>
            <p className="whitespace-pre-wrap break-words">{guess}</p>
          </>
        ) : (
          <p>Answer revealed. Rate how difficult this card felt.</p>
        )
      ) : (
        <Textarea
          label="Your best guess"
          hint="Optional. Try from memory before you flip the card. Your text stays on this page."
          rows={2}
          autoComplete="off"
          value={guess}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </div>
  );
}
