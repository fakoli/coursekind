import { useState, useCallback, useEffect, useRef } from 'react';
import { Play, RotateCcw, Eye, EyeOff, Loader2, CheckCircle, XCircle, AlertCircle } from 'lucide-react';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { executeCode, outputMatches, type ExecutionResult } from '../../services/codeExecution';
import type { SandboxData } from '../../types';

interface PracticeResult extends ExecutionResult {
  output_matches?: boolean;
  solution_seen: boolean;
}

interface CodeSandboxProps {
  sandbox: SandboxData;
  readOnly?: boolean;
  onCodeChange?: (code: string) => void;
  savedCode?: string;
  solutionSeen?: boolean;
  onSolutionRevealed?: () => void;
  onExecuted?: (code: string, result: PracticeResult) => Promise<void>;
}

export function CodeSandbox({
  sandbox,
  readOnly = false,
  onCodeChange,
  savedCode,
  solutionSeen = false,
  onSolutionRevealed,
  onExecuted,
}: CodeSandboxProps) {
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), [sandbox.language, sandbox.expected_output]);
  const [code, setCode] = useState(savedCode ?? sandbox.starter_code);
  const [isRunning, setIsRunning] = useState(false);
  const [lastRun, setLastRun] = useState<{ sandbox: SandboxData; result: PracticeResult } | null>(null);
  const result = lastRun && lastRun.sandbox.language === sandbox.language
    && lastRun.sandbox.expected_output === sandbox.expected_output ? lastRun.result : null;
  const [revealed, setRevealed] = useState(false);
  const [showSolution, setShowSolution] = useState(false);

  // The parent keys this editor by module and waits for saved state before
  // mounting. A progress acknowledgement must never erase the current output.
  const handleCodeChange = useCallback(
    (value: string) => {
      setCode(value);
      setLastRun(null);
      onCodeChange?.(value);
    },
    [onCodeChange]
  );

  const handleRun = useCallback(async () => {
    const controller = new AbortController();
    running.current = controller;
    setIsRunning(true);
    setLastRun(null);
    try {
      const executionResult = await executeCode(code, sandbox.language, controller.signal);
      if (controller.signal.aborted) return;
      const result: PracticeResult = {
        ...executionResult,
        output_matches: outputMatches(executionResult, sandbox.expected_output),
        solution_seen: solutionSeen || revealed,
      };
      setLastRun({ sandbox, result });
      await onExecuted?.(code, result);
    } catch (err) {
      if (controller.signal.aborted) return;
      setLastRun({ sandbox, result: {
        solution_seen: solutionSeen || revealed,
        success: false,
        output: '',
        error: err instanceof Error ? err.message : 'Unknown error',
        executionTime: 0,
      } });
    } finally {
      setIsRunning(false);
    }
  }, [code, sandbox, solutionSeen, revealed, onExecuted]);

  const handleReset = useCallback(() => {
    setCode(sandbox.starter_code);
    setLastRun(null);
    onCodeChange?.(sandbox.starter_code);
  }, [sandbox.starter_code, onCodeChange]);

  const languageLabel = sandbox.language === 'python' ? 'Python' : 'JavaScript';

  return (
    <div className="space-y-4">
      {/* Instructions */}
      {sandbox.instructions && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <h4 className="font-medium text-blue-900 mb-2">Instructions</h4>
          <p className="text-sm text-blue-800 whitespace-pre-wrap">{sandbox.instructions}</p>
        </div>
      )}

      {/* Code Editor Section */}
      <div className="border border-gray-300 rounded-lg overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-gray-100 px-3 py-2 border-b border-gray-300">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-gray-700">{languageLabel}</span>
            <span className="hidden text-xs text-gray-500 sm:inline">Code Editor</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleReset}
              disabled={isRunning}
              className="flex min-h-11 shrink-0 items-center gap-1 whitespace-nowrap px-3 py-2 text-sm font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-200 rounded transition-colors"
              title="Reset to starter code"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
            <button
              onClick={handleRun}
              disabled={isRunning || !code.trim()}
              className="flex min-h-11 shrink-0 items-center gap-1 whitespace-nowrap px-3 py-2 text-sm font-medium text-white bg-green-600 hover:bg-green-700 disabled:bg-gray-400 rounded transition-colors"
            >
              {isRunning ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Play className="w-3 h-3" />
              )}
              Run Code
            </button>
          </div>
        </div>

        {/* Editor */}
        <div className="relative">
          <textarea
            aria-label="Practice code"
            value={code}
            onChange={(e) => handleCodeChange(e.target.value)}
            disabled={readOnly || isRunning}
            className="w-full h-64 p-4 font-mono text-sm bg-gray-900 text-gray-100 resize-none focus:outline-none"
            placeholder={`Write your ${languageLabel} code here...`}
            spellCheck={false}
          />
        </div>

        {/* Output Section */}
        <div className="border-t border-gray-300">
          <div className="flex items-center justify-between bg-gray-100 px-4 py-2 border-b border-gray-200">
            <span className="text-sm font-medium text-gray-700">Output</span>
            {result && (
              <div className="flex items-center gap-2">
                {!result.success && <XCircle className="w-4 h-4 text-red-600" />}
                {result.output_matches === true && <CheckCircle className="w-4 h-4 text-green-600" />}
                {result.output_matches === false && <AlertCircle className="w-4 h-4 text-amber-700" />}
                <span className="text-xs text-gray-500">
                  {result.executionTime.toFixed(0)}ms
                </span>
              </div>
            )}
          </div>
          <div className="bg-gray-900 p-4 min-h-[100px] max-h-[200px] overflow-auto">
            {isRunning ? (
              <div className="flex items-center gap-2 text-gray-400">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span className="text-sm">Running...</span>
              </div>
            ) : result ? (
              result.success ? (
                <pre className="text-sm text-gray-100 font-mono whitespace-pre-wrap break-words">
                  {result.output}
                </pre>
              ) : (
                <pre className="text-sm text-red-400 font-mono whitespace-pre-wrap break-words">
                  Error: {result.error}
                </pre>
              )
            ) : (
              <span className="text-sm text-gray-500 italic">
                Click &quot;Run Code&quot; to execute your code
              </span>
            )}
          </div>
          {!isRunning && result?.success && (
            <OutputFeedback result={result} expected={sandbox.expected_output} />
          )}
        </div>
      </div>

      {/* Solution Section */}
      {sandbox.solution_code && (
        <div className="border border-gray-300 rounded-lg overflow-hidden">
          <button
            aria-expanded={showSolution}
            onClick={() => {
              setShowSolution(!showSolution);
              if (!revealed && !solutionSeen) onSolutionRevealed?.();
              setRevealed(true);
            }}
            className="flex items-center justify-between w-full bg-gray-100 px-4 py-2 hover:bg-gray-200 transition-colors"
          >
            <span className="text-sm font-medium text-gray-700">Solution</span>
            <div className="flex items-center gap-1 text-gray-500">
              {showSolution ? (
                <>
                  <EyeOff className="w-4 h-4" />
                  <span className="text-xs">Hide</span>
                </>
              ) : (
                <>
                  <Eye className="w-4 h-4" />
                  <span className="text-xs">Show</span>
                </>
              )}
            </div>
          </button>
          {showSolution && (
            <SyntaxHighlighter
              style={oneDark}
              language={sandbox.language}
              PreTag="div"
              customStyle={{
                margin: 0,
                borderRadius: 0,
                fontSize: '0.875rem',
              }}
            >
              {sandbox.solution_code}
            </SyntaxHighlighter>
          )}
        </div>
      )}
    </div>
  );
}

export function OutputFeedback({ result, expected }: { result: ExecutionResult; expected?: string | null }) {
  const matches = 'output_matches' in result ? result.output_matches : outputMatches(result, expected);
  if (matches === false) {
    return (
      <div role="status" className="bg-amber-50 px-4 py-3 text-sm text-amber-950">
        <p className="font-medium">The code ran, but the output doesn’t match.</p>
        <p className="mt-1">Compare your result with the expected output.</p>
        <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-words">{expected}</pre>
      </div>
    );
  }
  return (
    <p role="status" className={`px-4 py-3 text-sm ${matches ? 'bg-green-50 text-green-900' : 'bg-gray-50 text-gray-700'}`}>
      {matches ? 'Output matches the expected result.'
        : result.outputState === 'truncated' ? 'Output truncated. Try printing a shorter result to check it.'
        : 'Code ran. No expected output was set for this exercise.'}
    </p>
  );
}
