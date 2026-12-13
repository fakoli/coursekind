import { CasePractice } from '../components/CasePractice';
import { useAuthContext } from '../components/common/AuthContext';
import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { checkPath } from '../api/weekly';
import { Link, useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Edit,
  ChevronLeft,
  ChevronRight,
  FileText,
  HelpCircle,
  BookOpen,
  Sparkles,
  Code,
} from 'lucide-react';
import { Card, CardContent } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { MarkdownRenderer } from '../components/common/MarkdownRenderer';
import { RatingButtons } from '../components/flashcards/RatingButtons';
import { FlashcardFilter } from '../components/flashcards/FlashcardFilter';
import { CodeSandbox } from '../components/module-editor/CodeSandbox';
import { useModule, useModules } from '../hooks/useModules';
import { useCourse } from '../hooks/useCourses';
import { useUpdateModuleProgress, useModuleProgress } from '../hooks/useProgress';
import { RecallPrompt } from '../components/flashcards/RecallPrompt';
import { ApiError } from '../api/client';
import { useActiveStudyTime } from '../hooks/useActiveStudyTime';
import type { ExecutionResult } from '../services/codeExecution';
import type { UpdateModuleProgressRequest } from '../api/progress';
import { useModuleGeneration } from '../hooks/useModuleGeneration';
import { useToast } from '../hooks/useToast';
import {
  useFlashcardRatings,
  useFlashcardRatingSummary,
  useRateFlashcard,
} from '../hooks/useFlashcardRatings';
import type { FlashcardFilter as FilterType, FlashcardRating, QuizQuestionData } from '../types';

type ViewTab = 'content' | 'flashcards' | 'quiz' | 'practice';

interface FlashcardReviewEncounter {
  actionKey: string;
  cardKey: string;
  saved: boolean;
  startedAt: number;
}

export function ModuleViewer() {
  const { user } = useAuthContext();
  const { courseId, moduleId } = useParams();
  return <StudyModule key={`${user?.id}:${courseId}:${moduleId}`} />;
}

function StudyModule() {
  const { user } = useAuthContext();
  const { courseId, moduleId } = useParams<{ courseId: string; moduleId: string }>();
  const navigate = useNavigate();
  const { error: showError } = useToast();
  const [isCompleting, setIsCompleting] = useState(false);

  const [requestedTab, setActiveTab] = useState<ViewTab>('content');
  const [currentFlashcardIndex, setCurrentFlashcardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [guess, setGuess] = useState({ card: '', text: '' });
  const [quizConflict, setQuizConflict] = useState(false);
  const [attemptQuestions, setAttemptQuestions] = useState<QuizQuestionData[] | null>(null);
  const [solutionRevealed, setSolutionRevealed] = useState(false);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizSubmissionPending, setQuizSubmissionPending] = useState(false);
  const [submittedQuizAnswers, setSubmittedQuizAnswers] = useState<Record<number, number> | null>(null);
  const [flashcardFilter, setFlashcardFilter] = useState<FilterType>('all');
  const [localPracticeCode, setLocalPracticeCode] = useState<string | null>(null);
  const [failedStudyActions, setFailedStudyActions] = useState(new Map<string, UpdateModuleProgressRequest>());
  const hasFailedQuiz = [...failedStudyActions.values()].some(action => action.action === 'submit_quiz');
  const unsavedStudyActions = useRef(new Map<string, UpdateModuleProgressRequest>());
  const firstFailed = failedStudyActions.entries().next().value;
  const failedStudyAction = firstFailed ? { key: firstFailed[0], data: firstFailed[1] } : null;
  const [personalSaveError, setPersonalSaveError] = useState(false);
  const personalDraft = useRef<UpdateModuleProgressRequest>({ action: 'save_state' });
  const eventRequests = useRef(new Map<string, UpdateModuleProgressRequest>());
  // The currently displayed quiz draft may start a new encounter. Previously
  // submitted encounters stay immutable in the request/recovery maps.
  const quizEncounterKey = useRef<string | null>(null);
  const takeStudyTime = useActiveStudyTime();

  const { data: courseData } = useCourse(courseId || '');
  const { data: module, isLoading, error, refetch: refreshModule, isFetchedAfterMount: moduleChecked } = useModule(courseId || '', moduleId || '');
  const { data: modules } = useModules(courseId || '');
  const updateProgress = useUpdateModuleProgress();
  const {
    data: saved, isLoading: personalLoading, error: personalError,
    isFetchedAfterMount: progressChecked, refetch: refreshProgress,
  } = useModuleProgress(courseId || '', moduleId || '');
  // A shared course can be revoked while this page is unmounted.
  const personal = progressChecked && !personalError ? saved : undefined;
  const { mutateAsync: mutateProgress } = updateProgress;
  const saveAction = useCallback(async (key: string, data: UpdateModuleProgressRequest) => {
    let request = eventRequests.current.get(key);
    if (!request) {
      request = { ...data, event_id: crypto.randomUUID() };
      if (data.action !== 'save_state') request.time_spent_seconds = takeStudyTime();
      eventRequests.current.set(key, request);
    }
    unsavedStudyActions.current.set(key, request);
    try {
      const result = await mutateProgress({ courseId: courseId!, moduleId: moduleId!, data: request });
      unsavedStudyActions.current.delete(key);
      setFailedStudyActions(previous => { const next = new Map(previous); next.delete(key); return next; });
      return result;
    } catch (error) {
      if (request.action === 'submit_quiz' && error instanceof ApiError && error.status === 409) {
        // The server rejected this exact version. Retrying cannot commit it.
        eventRequests.current.delete(key);
        unsavedStudyActions.current.delete(key);
        setFailedStudyActions(previous => { const next = new Map(previous); next.delete(key); return next; });
        quizEncounterKey.current = null;
        setQuizConflict(true);
      } else {
        setFailedStudyActions(previous => new Map(previous).set(key, request));
      }
      throw error;
    }
  }, [courseId, moduleId, mutateProgress, takeStudyTime]);
  const handleExampleExecuted = useCallback(async (_code: string, result: ExecutionResult) => {
    try {
      await saveAction(`example:${crypto.randomUUID()}`, { action: 'practice', practice_result: { success: result.success, output: result.output, error: result.error } });
    } catch { showError('Could not save your example run. Please try again.'); }
  }, [saveAction, showError]);
  const savePersonal = async (data: UpdateModuleProgressRequest) => {
    const draft: UpdateModuleProgressRequest = { ...personalDraft.current, ...data, action: 'save_state' };
    personalDraft.current = draft;
    try {
      await updateProgress.mutateAsync({ courseId: courseId!, moduleId: moduleId!, data: { ...draft } });
      if (personalDraft.current === draft) {
        personalDraft.current = { action: 'save_state' };
        setPersonalSaveError(false);
      }
    } catch { if (personalDraft.current === draft) setPersonalSaveError(true); }
  };
  const retryFailedStudySave = async () => {
    const failed = failedStudyAction;
    if (!failed || quizSubmissionPending || isCompleting || updateProgress.isPending) return;
    const isQuiz = failed.data.action === 'submit_quiz';
    if (isQuiz) setQuizSubmissionPending(true);
    try {
      await saveAction(failed.key, failed.data);
      if (failed.data.append_quiz_questions) resetQuiz();
      if (isQuiz && failed.key === quizEncounterKey.current) {
        const snapshot = Object.fromEntries(
          Object.entries(failed.data.quiz_answers ?? {}).map(([index, answer]) => [Number(index), answer]),
        );
        setQuizAnswers(snapshot);
        setSubmittedQuizAnswers(snapshot);
        setQuizSubmitted(true);
      }
    } catch {
      // saveAction keeps transient failures available and retires version conflicts.
    } finally {
      if (isQuiz) setQuizSubmissionPending(false);
    }
  };

  // Flashcard rating hooks
  const { data: ratingsData } = useFlashcardRatings(courseId || '', moduleId || '');
  const { data: ratingSummary } = useFlashcardRatingSummary(courseId || '', moduleId || '');
  const rateFlashcard = useRateFlashcard();

  // Quiz generation hook
  const { generateMoreQuizQuestions } = useModuleGeneration();
  const [extendingQuiz, setExtendingQuiz] = useState(false);
  const unsavedQuestions = [...failedStudyActions.values()].some(action => action.append_quiz_questions);
  const extensionPending = extendingQuiz || unsavedQuestions;

  // Create a map of flashcard index to rating for quick lookup
  const ratingsMap = useMemo(() => {
    const map = new Map<number, FlashcardRating>();
    if (ratingsData) {
      ratingsData.forEach((r) => map.set(r.flashcard_index, r.rating));
    }
    return map;
  }, [ratingsData]);

  const hasTrackedContentRead = useRef(false);
  const flashcardReviewEncounter = useRef<FlashcardReviewEncounter | null>(null);
  const flashcardReviewSequence = useRef(0);
  const pendingFlashcardReviews = useRef(new Map<string, Promise<void>>());

  // Combine module quiz questions with extra generated questions
  const currentQuestions = useMemo(() => {
    const moduleQuestions = module?.quiz?.questions || [];
    return [...moduleQuestions, ...(personal?.extra_quiz_questions ?? [])];
  }, [module?.quiz?.questions, personal?.extra_quiz_questions]);

  // React Query replaces data on refetch. Keep both the draft and feedback
  // bound to the exact question/option order the learner answered.
  const allQuizQuestions = attemptQuestions ?? currentQuestions;
  const versionChanged = attemptQuestions !== null &&
    JSON.stringify(attemptQuestions) !== JSON.stringify(currentQuestions);
  const quizChanged = quizConflict || (!quizSubmitted && !quizSubmissionPending && versionChanged);

  const resetQuiz = () => {
    quizEncounterKey.current = null;
    setAttemptQuestions(null);
    setQuizAnswers({});
    setSubmittedQuizAnswers(null);
    setQuizSubmitted(false);
    setQuizConflict(false);
  };

  const reloadQuiz = async () => {
    const [lesson, progress] = await Promise.all([refreshModule(), refreshProgress()]);
    if (lesson.isError || progress.isError) {
      showError('Could not refresh your quiz. Please try again.');
      return;
    }
    resetQuiz();
  };

  const availableTabs: ViewTab[] = [
    ...(module?.content_markdown.trim() ? ['content' as const] : []),
    ...(module?.flashcards.length ? ['flashcards' as const] : []),
    ...(allQuizQuestions.length ? ['quiz' as const] : []),
    ...(module?.sandbox ? ['practice' as const] : []),
  ];
  const activeTab = availableTabs.includes(requestedTab) ? requestedTab : availableTabs[0];

  // Filter flashcards based on selected filter
  const filteredFlashcards = useMemo(() => {
    if (!module?.flashcards) return [];
    if (flashcardFilter === 'all') {
      return module.flashcards.map((fc, i) => ({ ...fc, originalIndex: i }));
    }
    return module.flashcards
      .map((fc, i) => ({ ...fc, originalIndex: i }))
      .filter((fc) => {
        const rating = ratingsMap.get(fc.originalIndex);
        if (flashcardFilter === 'unrated') return rating === undefined;
        return rating === flashcardFilter;
      });
  }, [module?.flashcards, flashcardFilter, ratingsMap]);

  const safeFlashcardIndex = Math.min(currentFlashcardIndex, Math.max(0, filteredFlashcards.length - 1));

  const displayedCard = filteredFlashcards[safeFlashcardIndex];
  const displayedKey = displayedCard?.id ?? `index:${displayedCard?.originalIndex}`;
  const guessText = guess.card === displayedKey ? guess.text : '';

  // Handle rating a flashcard
  const trackFlashcardReview = (): Promise<void> => {
    const flashcard = filteredFlashcards[safeFlashcardIndex];
    const cardKey = flashcard?.id ?? `index:${flashcard?.originalIndex}`;
    if (!courseId || !moduleId || !flashcard) return Promise.resolve();
    const now = Date.now();
    let encounter = flashcardReviewEncounter.current;
    if (encounter?.cardKey === cardKey) {
      const pending = pendingFlashcardReviews.current.get(encounter.actionKey);
      if (pending) return pending;
      // An unsaved encounter always retries the same event ID. A saved encounter
      // remains one interaction until the card is left or study resumes after 30m.
      if (!encounter.saved || now - encounter.startedAt <= 30 * 60 * 1000) {
        if (encounter.saved) return Promise.resolve();
      } else {
        encounter = null;
      }
    } else {
      encounter = null;
    }
    if (!encounter) {
      const sequence = ++flashcardReviewSequence.current;
      encounter = {
        actionKey: `card:${cardKey}:encounter:${sequence}`,
        cardKey,
        saved: false,
        startedAt: now,
      };
      flashcardReviewEncounter.current = encounter;
    }
    const pending = pendingFlashcardReviews.current.get(encounter.actionKey);
    if (pending) return pending;
    const currentEncounter = encounter;
    const saved = saveAction(encounter.actionKey, {
      action: 'review_flashcard', flashcard_id: flashcard.id,
      attempted_before_reveal: Boolean(guessText.trim()),
    })
      .then(() => { currentEncounter.saved = true; })
      .catch(error => {
        showError('Could not save your flashcard review. Please try again.');
        throw error;
      })
      .finally(() => { pendingFlashcardReviews.current.delete(currentEncounter.actionKey); });
    pendingFlashcardReviews.current.set(currentEncounter.actionKey, saved);
    return saved;
  };

  const handleFlipFlashcard = () => {
    if (!isFlipped) void trackFlashcardReview().catch(() => {});
    setIsFlipped(!isFlipped);
  };

  const handleRateFlashcard = (rating: FlashcardRating) => {
    if (!courseId || !moduleId) return;
    const flashcard = filteredFlashcards[safeFlashcardIndex];
    if (!flashcard) return;
    void trackFlashcardReview().catch(() => {});

    rateFlashcard.mutate({
      courseId,
      moduleId,
      flashcardIndex: flashcard.originalIndex,
      flashcardId: flashcard.id,
      rating,
    });
  };

  // Reset index when filter changes - MUST be before early returns to follow Rules of Hooks
  useEffect(() => {
    setCurrentFlashcardIndex(0);
    setGuess({ card: '', text: '' });
    setIsFlipped(false);
    flashcardReviewEncounter.current = null;
  }, [flashcardFilter]);

  if (isLoading || (!moduleChecked && !error)) {
    return (
      <div className="space-y-6 page-enter">
        <div className="animate-pulse">
          <div className="h-8 bg-gray-200 rounded w-1/3 mb-4"></div>
          <div className="h-4 bg-gray-200 rounded w-full mb-2"></div>
          <div className="h-4 bg-gray-200 rounded w-2/3"></div>
        </div>
      </div>
    );
  }

  if (error || !module) {
    return (
      <div className="text-center py-12">
        <h2 className="text-xl font-semibold text-gray-900">Module not found</h2>
        <Button variant="secondary" className="mt-4" onClick={() => navigate(-1)}>
          Go Back
        </Button>
      </div>
    );
  }

  const isEditable = courseData?.course.source === 'database' && courseData.course.author_id === user?.id;
  const currentModuleIndex = modules?.findIndex((m) => m.id === moduleId) ?? -1;
  const prevModule = currentModuleIndex > 0 ? modules?.[currentModuleIndex - 1] : null;
  const nextModule = modules && currentModuleIndex < modules.length - 1
    ? modules[currentModuleIndex + 1]
    : null;

  const handleFlashcardNav = (direction: 'prev' | 'next') => {
    setIsFlipped(false);
    setGuess({ card: '', text: '' });

    // Track flashcard review when navigating to next card (indicates user reviewed current card)
    if (direction === 'next') void trackFlashcardReview().catch(() => {});

    if (direction === 'prev' && safeFlashcardIndex > 0) {
      setCurrentFlashcardIndex(safeFlashcardIndex - 1);
      flashcardReviewEncounter.current = null;
    } else if (direction === 'next' && safeFlashcardIndex < filteredFlashcards.length - 1) {
      setCurrentFlashcardIndex(safeFlashcardIndex + 1);
      flashcardReviewEncounter.current = null;
    }
  };

  const handleQuizAnswer = (questionIndex: number, answerIndex: number) => {
    if (!quizSubmitted && !quizSubmissionPending && !quizChanged) {
      setAttemptQuestions(allQuizQuestions);
      if (quizAnswers[questionIndex] !== answerIndex) quizEncounterKey.current = null;
      // Editing the draft never deletes or changes a submitted encounter.
      setQuizAnswers({ ...quizAnswers, [questionIndex]: answerIndex });
    }
  };

  const handleQuizSubmit = async () => {
    if (!courseId || !moduleId || quizSubmissionPending || quizChanged || isCompleting
      || [...unsavedStudyActions.current.values()].some(action => action.action === 'submit_quiz')) return;
    const snapshot = { ...quizAnswers };
    const score = Math.round(allQuizQuestions.filter((q, i) => snapshot[i] === q.correct_index).length / allQuizQuestions.length * 100);
    const encounterKey = quizEncounterKey.current ?? `quiz:${crypto.randomUUID()}`;
    quizEncounterKey.current = encounterKey;
    setQuizSubmissionPending(true);
    try {
      await saveAction(encounterKey, {
        action: 'submit_quiz', quiz_score: score, quiz_answers: snapshot, quiz_snapshot: allQuizQuestions,
      });
      setSubmittedQuizAnswers(snapshot);
      setQuizSubmitted(true);
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 409)) {
        showError('Could not save your quiz. Please try again.');
      }
    }
    finally { setQuizSubmissionPending(false); }
  };

  const calculateQuizScore = () => {
    if (allQuizQuestions.length === 0) return 0;
    const answers = submittedQuizAnswers ?? quizAnswers;
    let correct = 0;
    allQuizQuestions.forEach((q, i) => {
      if (answers[i] === q.correct_index) correct++;
    });
    return Math.round((correct / allQuizQuestions.length) * 100);
  };

  const handleGenerateMoreQuestions = async () => {
    if (!courseId || !moduleId || extensionPending || isCompleting) return;
    // A new draft must not start while generation or its follow-up save
    // can still reset that draft. Publish the expanded set in one render.
    setExtendingQuiz(true);
    try {
      const newQuestions = await generateMoreQuizQuestions(courseId, moduleId);
      if (!newQuestions) return;
      await saveAction(`questions:${crypto.randomUUID()}`, {
        action: 'save_state', append_quiz_questions: newQuestions,
      });
      resetQuiz();
    } catch {
      // Retry the original write without another paid generation.
      showError('Questions generated but not saved. Use Retry study save.');
    } finally {
      setExtendingQuiz(false);
    }
  };

  const currentFlashcard = filteredFlashcards[safeFlashcardIndex];
  const currentRating = currentFlashcard ? ratingsMap.get(currentFlashcard.originalIndex) : undefined;

  const handleCompleteModule = async () => {
    if (!courseId || !moduleId || isCompleting || quizSubmissionPending || extensionPending) return;
    setIsCompleting(true);
    try {
      if (activeTab === 'flashcards') await trackFlashcardReview();
      await Promise.all(pendingFlashcardReviews.current.values());
      for (const [key, request] of [...unsavedStudyActions.current]) {
        if (key !== 'complete') await saveAction(key, request);
      }
      await saveAction('complete', { action: 'complete' });
      navigate(nextModule
        ? `/courses/${courseId}/modules/${nextModule.id}`
        : `/courses/${courseId}`);
    } catch {
      showError('Could not save your progress. Please try again.');
    } finally {
      setIsCompleting(false);
    }
  };

  return (
    <div className="space-y-6 page-enter">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-start gap-4 min-w-0 flex-1">
          <button
            aria-label="Back"
            onClick={() => navigate(`/courses/${courseId}`)}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors flex-shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <p className="text-sm text-gray-500 truncate">{courseData?.course.title}</p>
            <h1 className="text-2xl font-bold text-gray-900 break-words">{module.title}</h1>
          </div>
        </div>
        {isEditable && (
          <Button
            variant="secondary"
            onClick={() => navigate(`/courses/${courseId}/modules/${moduleId}/edit`)}
          >
            <Edit className="w-4 h-4 mr-2" />
            Edit
          </Button>
        )}
      </div>

      {quizChanged && <p role="alert">This quiz changed. <Button disabled={hasFailedQuiz || quizSubmissionPending} onClick={reloadQuiz}>Reload the current quiz</Button></p>}
      {failedStudyAction && <div role="alert">{failedStudyActions.size} study action(s) have not been saved. <Button disabled={updateProgress.isPending || quizSubmissionPending} onClick={() => { void retryFailedStudySave(); }}>Retry study save</Button></div>}
      {unsavedQuestions && <p role="status">Your new questions are waiting to be saved. Retry the save to use them without generating again.</p>}
      {personalSaveError && <div role="alert">Could not save your personal changes. <Button onClick={() => savePersonal(personalDraft.current)}>Retry save</Button></div>}
      {personalError && <p role="alert">Could not load saved study state. Reload before editing your personal practice.</p>}
      {personal?.quiz_attempts ? <p>Saved quiz attempts: {personal.quiz_attempts} · Latest score: {personal.quiz_score}%</p> : null}
      {personal?.quiz_history?.length ? (
        <details className="rounded-xl border border-gray-200 p-3 text-sm">
          <summary className="cursor-pointer font-medium">Attempt history</summary>
          <ol className="space-y-4 mt-3">
            {personal.quiz_history.map((attempt, i) => (
              <li key={i} className="break-words">
                <p className="font-medium">{new Date(attempt.created_at).toLocaleString()} · {attempt.score}%</p>
                <p className="text-gray-600">{attempt.version
                  ? `Version ${attempt.version.slice(0, 8)} · ${attempt.version_attempt === 1 ? 'First attempt' : 'Retry ' + ((attempt.version_attempt ?? 1) - 1)}`
                  : 'Version unavailable'}</p>
                {attempt.items?.map((item, index) => (
                  <div key={index} className="border-l-2 border-indigo-200 mt-2 pl-3 whitespace-pre-wrap">
                    <p>{item.question}</p>
                    <p>Your answer · {item.chosen}</p>
                    <p>{item.matched ? 'Correct' : `Correct answer · ${item.correct}`}</p>
                  </div>
                ))}
              </li>
            ))}
          </ol>
        </details>
      ) : null}
      {/* Tabs */}
      <div className="border-b border-gray-200">
        <nav aria-label="Module study activities" className="collection-tabs activity-tabs">
          {module.content_markdown.trim() && <button
            aria-pressed={activeTab === 'content'}
            onClick={() => setActiveTab('content')}
            className="font-medium text-sm flex items-center gap-2"
          >
            <BookOpen className="w-4 h-4" />
            Content
          </button>}
          {module.flashcards.length > 0 && (
            <button
              aria-pressed={activeTab === 'flashcards'}
              onClick={() => setActiveTab('flashcards')}
              className="font-medium text-sm flex items-center gap-2"
            >
              <FileText className="w-4 h-4" />
              Flashcards ({module.flashcards.length})
            </button>
          )}
          {allQuizQuestions.length > 0 && (
            <button
              aria-pressed={activeTab === 'quiz'}
              onClick={() => setActiveTab('quiz')}
              className="font-medium text-sm flex items-center gap-2"
            >
              <HelpCircle className="w-4 h-4" />
              Quiz ({allQuizQuestions.length})
            </button>
          )}
          {module.sandbox && (
            <button
              aria-pressed={activeTab === 'practice'}
              onClick={() => setActiveTab('practice')}
              className="font-medium text-sm flex items-center gap-2"
            >
              <Code className="w-4 h-4" />
              Practice
            </button>
          )}
        </nav>
      </div>

      {/* Content */}
      {availableTabs.length === 0 && <p>This module has no study activities yet. You can return later or explicitly finish it.</p>}
      {activeTab === 'content' && module.content_markdown.trim() && (
        <Card>
          <CardContent>
            <MarkdownRenderer
              content={module.content_markdown || '*No content yet*'}
              enableRunnable
              onCodeExecuted={handleExampleExecuted}
            />
            {!!module.case_questions?.length && <CasePractice key={module.id} questions={module.case_questions} />}
            <Button className="mt-4" disabled={updateProgress.isPending} onClick={async () => {
              try {
                await saveAction('read', { action: 'read_content' });
                hasTrackedContentRead.current = true;
                eventRequests.current.delete('read');
              } catch { showError('Could not save your reading. Please try again.'); }
            }}>{personal?.content_read || hasTrackedContentRead.current ? 'Content read — study again' : 'Mark content read'}</Button>
          </CardContent>
        </Card>
      )}

      {/* Flashcards */}
      {activeTab === 'flashcards' && module.flashcards.length > 0 && (
        <div className="flex flex-col items-center space-y-6">
          {/* Filter dropdown */}
          <div className="w-full max-w-2xl flex justify-end">
            <FlashcardFilter
              currentFilter={flashcardFilter}
              onFilterChange={setFlashcardFilter}
              summary={ratingSummary}
            />
          </div>

          {filteredFlashcards.length === 0 ? (
            <Card className="w-full max-w-2xl">
              <CardContent className="text-center py-12">
                <p className="text-gray-500">No flashcards match this filter.</p>
                <Button
                  variant="secondary"
                  className="mt-4"
                  onClick={() => setFlashcardFilter('all')}
                >
                  Show All Cards
                </Button>
              </CardContent>
            </Card>
          ) : (
            <>
              <button
                type="button"
                aria-label="Flip flashcard"
                aria-pressed={isFlipped}
                onClick={handleFlipFlashcard}
                className="w-full max-w-2xl h-72 cursor-pointer"
                style={{ perspective: '1000px' }}
              >
                <div
                  className="relative w-full h-full transition-transform duration-500"
                  style={{
                    transformStyle: 'preserve-3d',
                    transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
                  }}
                >
                  {/* Front */}
                  <Card
                    className="absolute w-full h-full flex items-center justify-center p-8"
                    style={{ backfaceVisibility: 'hidden' }}
                  >
                    <p className="text-lg text-center">{currentFlashcard?.front}</p>
                  </Card>
                  {/* Back */}
                  <Card
                    className="absolute w-full h-full flex flex-col items-center justify-center p-8 bg-indigo-50"
                    style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
                  >
                    <p className="text-lg text-center mb-4">{currentFlashcard?.back}</p>
                  </Card>
                </div>
              </button>
              <RecallPrompt revealed={isFlipped} guess={guessText}
                onChange={text => setGuess({ card: displayedKey, text })} />
              {isFlipped && <RatingButtons onRate={handleRateFlashcard} currentRating={currentRating} isLoading={rateFlashcard.isPending} />}

              <div className="flex items-center gap-4">
                <Button
                  variant="secondary"
                  onClick={() => handleFlashcardNav('prev')}
                  aria-label="Previous flashcard"
                  disabled={safeFlashcardIndex === 0}
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <span className="text-gray-500">
                  {safeFlashcardIndex + 1} / {filteredFlashcards.length}
                </span>
                <Button
                  variant="secondary"
                  onClick={() => handleFlashcardNav('next')}
                  aria-label="Next flashcard"
                  disabled={safeFlashcardIndex === filteredFlashcards.length - 1}
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>

              <p className="text-sm text-gray-500">Tap or press Enter/Space to flip · Reviewed {module.flashcards.filter(c => c.id && personal?.reviewed_card_ids?.includes(c.id)).length} of {module.flashcards.length} cards</p>
            </>
          )}
        </div>
      )}

      {/* Quiz */}
      {activeTab === 'quiz' && allQuizQuestions.length > 0 && (
        <div className="space-y-6">
          {quizSubmitted && (
            <Card className="bg-indigo-50">
              <CardContent>
                <div className="text-center">
                  <p className="text-2xl font-bold text-indigo-600">
                    Score: {calculateQuizScore()}%
                  </p>
                  <p className="text-gray-600 mt-1">
                    {calculateQuizScore() === 100 ? 'All answers correct on this attempt.' :
                      'Review tomorrow from your dashboard. Missed questions stay scheduled even if you retry now.'}
                  </p>
                  <div className="flex flex-wrap justify-center gap-3 mt-4">
                    <Button
                      variant="secondary"
                      onClick={resetQuiz}
                      disabled={extensionPending || isCompleting}
                    >
                      Retry Quiz
                    </Button>
                    {courseData?.course.ai_enabled && (
                      <Button
                        onClick={handleGenerateMoreQuestions}
                        disabled={extensionPending || isCompleting}
                        isLoading={extendingQuiz}
                      >
                        <Sparkles className="w-4 h-4 mr-2" />
                        Generate More Questions
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {courseId && moduleId && courseData?.course.ai_enabled && !!module.quiz?.questions.length &&
            !versionChanged && (quizSubmitted || personal?.has_current_quiz_attempt) && (
            <aside className="rounded-xl border border-indigo-200 bg-white p-5">
              <h2 className="font-semibold text-gray-900">Will it stick?</h2>
              <p className="mt-1 text-gray-700">Schedule a fresh problem for next week. You can practice now by explaining the idea to an AI student.</p>
              <Link className="inline-flex items-center min-h-11 text-indigo-700 font-semibold hover:underline" to={checkPath(courseId, moduleId)}>
                Teach the AI · One-week check
              </Link>
            </aside>
          )}

          {allQuizQuestions.map((question, qIndex) => (
            <Card key={qIndex}>
              <CardContent>
                <p className="font-medium mb-4 whitespace-pre-wrap [overflow-wrap:anywhere]">
                  {qIndex + 1}. {question.question}
                </p>
                <div className="space-y-2">
                  {question.options.map((option, oIndex) => {
                    const displayedAnswers = quizSubmitted && submittedQuizAnswers
                      ? submittedQuizAnswers
                      : quizAnswers;
                    const isSelected = displayedAnswers[qIndex] === oIndex;
                    const isCorrect = question.correct_index === oIndex;
                    let optionClass = 'border-gray-200 hover:border-indigo-300';

                    if (quizSubmitted) {
                      if (isCorrect) {
                        optionClass = 'border-green-500 bg-green-50';
                      } else if (isSelected && !isCorrect) {
                        optionClass = 'border-red-500 bg-red-50';
                      }
                    } else if (isSelected) {
                      optionClass = 'border-indigo-500 bg-indigo-50';
                    }

                    return (
                      <button
                        key={oIndex}
                        aria-pressed={quizAnswers[qIndex] === oIndex}
                        onClick={() => handleQuizAnswer(qIndex, oIndex)}
                        className={`w-full text-left p-3 rounded-lg border transition-colors whitespace-pre-wrap [overflow-wrap:anywhere] ${optionClass}`}
                        disabled={quizSubmitted || quizSubmissionPending || quizChanged}
                      >
                        {option}
                      </button>
                    );
                  })}
                </div>
                {quizSubmitted && submittedQuizAnswers?.[qIndex] !== question.correct_index && (
                  <p className="mt-3 text-sm text-gray-800">
                    Correct answer · {question.options[question.correct_index]}
                  </p>
                )}
                {quizSubmitted && question.explanation && (
                  <p className="mt-4 text-sm text-gray-600 bg-gray-50 p-3 rounded whitespace-pre-wrap [overflow-wrap:anywhere]">
                    <strong>Explanation:</strong> {question.explanation}
                  </p>
                )}
              </CardContent>
            </Card>
          ))}

          {hasFailedQuiz && <p role="status">Save your previous quiz attempt before submitting again. Your edited answers are kept. Use Retry study save.</p>}
          {!quizSubmitted && (
            <Button
              onClick={handleQuizSubmit}
              disabled={quizSubmissionPending || quizChanged || isCompleting || hasFailedQuiz || Object.keys(quizAnswers).length !== allQuizQuestions.length}
              isLoading={quizSubmissionPending}
            >
              Submit Quiz
            </Button>
          )}
        </div>
      )}

      {/* Practice Sandbox */}
      {activeTab === 'practice' && module.sandbox && (
        <Card>
          <CardContent>
            {personalLoading || (!progressChecked && !personalError) ? <p>Loading saved practice…</p> : personalError ? null : <CodeSandbox
              key={`${courseId}:${moduleId}`}
              sandbox={module.sandbox}
              savedCode={localPracticeCode ?? personal?.practice_code ?? undefined}
              solutionSeen={personal?.solution_seen || solutionRevealed}
              onSolutionRevealed={() => {
                setSolutionRevealed(true);
                void saveAction('solution', { action: 'save_state', solution_seen: true })
                  .catch(() => showError('Could not save your solution view. Use Retry study save.'));
              }}
              onCodeChange={code => {
                setLocalPracticeCode(code);
                void savePersonal({ action: 'save_state', practice_code: code });
              }}
              onExecuted={async (code, result) => {
                try {
                  await saveAction(`practice:${crypto.randomUUID()}`, { action: 'practice', practice_code: code,
                    practice_result: { success: result.success, output: result.output, error: result.error,
                      output_matches: result.output_matches, solution_seen: result.solution_seen } });
                } catch { showError('Could not save your practice run. Please try again.'); }
              }}
            />}
            {personal?.practice_history?.length ? <details><summary>Saved practice runs: {personal.practice_history.length}</summary><ol className="space-y-3">{personal.practice_history.map((attempt, index) => <li key={index}><p>{new Date(attempt.created_at).toLocaleString()} · {attempt.result.success ? 'Executed' : 'Execution error'}
              {attempt.result.output_matches !== undefined && (attempt.result.output_matches ? ' · Output matched' : ' · Output differed')}
              {attempt.result.solution_seen && ' · Solution viewed'}</p><pre className="text-sm whitespace-pre-wrap">{attempt.result.output || attempt.result.error}</pre></li>)}</ol></details> : null}
          </CardContent>
        </Card>
      )}

      {/* Navigation */}
      <div className="flex justify-between pt-6 border-t">
        {prevModule ? (
          <Button
            variant="secondary"
            onClick={() => navigate(`/courses/${courseId}/modules/${prevModule.id}`)}
          >
            <ChevronLeft className="w-4 h-4 mr-2" />
            {prevModule.title}
          </Button>
        ) : (
          <div />
        )}
        {nextModule ? (
          <Button
            onClick={handleCompleteModule}
            disabled={quizSubmissionPending || extensionPending}
            isLoading={isCompleting}
          >
            {nextModule.title}
            <ChevronRight className="w-4 h-4 ml-2" />
          </Button>
        ) : (
          <Button onClick={handleCompleteModule} disabled={quizSubmissionPending || extensionPending} isLoading={isCompleting}>
            Finish
          </Button>
        )}
      </div>
    </div>
  );
}
