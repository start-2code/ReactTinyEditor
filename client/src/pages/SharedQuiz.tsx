import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useParams } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Loader2, CheckCircle, ChevronLeft, ChevronRight, Clock } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import QuizTimer from "@/components/QuizTimer";

interface Quiz {
  id: number;
  title: string;
  content: string;
  pages: Array<{
    id: number;
    title: string;
    sections: Array<{
      id: number;
      title: string;
      content: string;
    }>;
  }>;
}

interface Answer {
  value: string;
  isCorrect: boolean;
  correctAnswer: string;
}

interface SectionAnswers {
  [key: string]: Answer;
}

export function SharedQuiz() {
  const { id } = useParams();
  const [username, setUsername] = useState("");
  const [selectedPageId, setSelectedPageId] = useState<number | null>(null);
  const [isStarted, setIsStarted] = useState(false);
  const [quizScore, setQuizScore] = useState<{ score: number; total: number } | null>(null);
  const [sectionAnswers, setSectionAnswers] = useState<Record<number, SectionAnswers>>({});
  const [currentSectionIndex, setCurrentSectionIndex] = useState(0);
  const [showResults, setShowResults] = useState(false);
  const [timeSpent, setTimeSpent] = useState(0); // Added state for time spent

  // Timer states
  const QUIZ_DURATION = 600; // 10 minutes in seconds
  const [timeRemaining, setTimeRemaining] = useState(QUIZ_DURATION);
  const [isTimerRunning, setIsTimerRunning] = useState(false);

  const { toast } = useToast();
  // Add ref to track if quiz has been submitted
  const isSubmitted = useRef(false);
  // Timer effect
  useEffect(() => {
    let timer: NodeJS.Timeout;

    if (isTimerRunning && timeRemaining > 0 && !showResults) {
      timer = setInterval(() => {
        setTimeRemaining((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            handleSubmitQuiz();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }

    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isTimerRunning, timeRemaining, showResults]);

  // Format time remaining
  const formatTime = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  // Calculate progress percentage
  const progressPercentage = ((QUIZ_DURATION - timeRemaining) / QUIZ_DURATION) * 100;

  const { data, isLoading, error } = useQuery<{ quiz: Quiz }>({
    queryKey: [`/api/quizzes/${id}/share`],
    enabled: !!id,
  });

  const currentPage = data?.quiz.pages.find((page) => page.id === selectedPageId);
  const currentSection = currentPage?.sections[currentSectionIndex];

  const navigateSection = (direction: 'prev' | 'next') => {
    if (!currentPage || !currentSection) return;

    // Always save current section's answers before navigation
    const currentAnswers = collectCurrentSectionAnswers();
    if (currentAnswers) {
      setSectionAnswers((prev) => ({
        ...prev,
        [currentSection.id]: currentAnswers,
      }));
    }

    if (direction === 'next' && currentSectionIndex < currentPage.sections.length - 1) {
      setCurrentSectionIndex((prev) => prev + 1);
    } else if (direction === 'prev' && currentSectionIndex > 0) {
      setCurrentSectionIndex((prev) => prev - 1);
    }
  };

  const collectCurrentSectionAnswers = () => {
    if (!currentSection) return null;

    const sectionElement = document.querySelector(`[data-section-id="${currentSection.id}"]`);
    if (!sectionElement) return null;

    const selects = sectionElement.querySelectorAll('select[data-correct-answer]');
    const answers: SectionAnswers = {};

    selects.forEach((select: Element) => {
      const elementId = select.id;
      const correctAnswer = select.getAttribute('data-correct-answer') || '';
      const selectedValue = (select as HTMLSelectElement).value;
      const isCorrect = selectedValue === correctAnswer;

      answers[elementId] = {
        value: selectedValue,
        isCorrect,
        correctAnswer,
      };
    });

    return answers;
  };

  const handleSubmitSection = () => {
    if (!currentSection) return;

    const answers = collectCurrentSectionAnswers();
    if (!answers) return;

    // Update the sectionAnswers state with the current section's answers
    setSectionAnswers((prev) => ({
      ...prev,
      [currentSection.id]: answers,
    }));

    navigateSection('next');
  };

  const handleSubmitQuiz = () => {
    if (!currentPage || !currentSection) return;

    // Save answers for the final section
    const finalSectionAnswers = collectCurrentSectionAnswers();
    if (!finalSectionAnswers) return;

    // Combine all section answers including the final section
    const allAnswers = {
      ...sectionAnswers,
      [currentSection.id]: finalSectionAnswers,
    };

    let totalScore = 0;
    let totalQuestions = 0;

    // Calculate scores for all sections
    currentPage.sections.forEach((section) => {
      const sectionResponses = allAnswers[section.id] || {};
      Object.values(sectionResponses).forEach((answer) => {
        if (answer.isCorrect) totalScore++;
        totalQuestions++;
      });
    });

    setQuizScore({ score: totalScore, total: totalQuestions });
    setSectionAnswers(allAnswers);
    setShowResults(true);
    isSubmitted.current = true;
    setTimeSpent(QUIZ_DURATION - timeRemaining); // Update timeSpent
    // Update leaderboard via WebSocket


    toast({
      title: "Quiz Submitted",
      description: `Your score: ${totalScore}/${totalQuestions}`,
    });
  };

  const transformContent = (htmlContent: string, sectionId: number) => {
    let dropdownIndex = 0;
    const transformedContent = htmlContent.replace(
      /<dropdown items="(.*?)"(?:\s+randomize="(\d*)")?\s*>(.*?)<\/dropdown>/g,
      (match, itemsStr, randomize, label) => {
        try {
          const decodedItemsStr = itemsStr
            .replace(/&quot;/g, '"')
            .replace(/&apos;/g, "'")
            .replace(/&amp;/g, '&');

          const items = JSON.parse(decodedItemsStr);
          if (!Array.isArray(items)) return match;

          const elementId = `quiz-select-${dropdownIndex}`;
          const currentAnswers = sectionAnswers[sectionId] || {};
          const submittedAnswer = currentAnswers[elementId];

          const allOptions = [...items];
          if (!allOptions.includes(label)) {
            allOptions.push(label);
          }

          // Only randomize if we haven't submitted answers for this section
          if (randomize && !submittedAnswer) {
            for (let i = allOptions.length - 1; i > 0; i--) {
              const j = Math.floor(Math.random() * (i + 1));
              [allOptions[i], allOptions[j]] = [allOptions[j], allOptions[i]];
            }
          }

          let selectClass = 'border-2 rounded px-2 py-1 mx-1 transition-all duration-200 inline-block';
          selectClass += submittedAnswer?.value ? ' w-fit' : ' min-w-[160px] max-w-[200px]';

          let feedbackMessage = '';
          let feedbackClass = 'ml-2 text-sm inline-block';

          if (submittedAnswer && showResults) {
            if (submittedAnswer.value === '') {
              selectClass += ' border-yellow-500';
              feedbackMessage = 'Please select an answer';
              feedbackClass += ' text-yellow-500';
            } else if (submittedAnswer.isCorrect) {
              selectClass += ' border-green-500';
              feedbackMessage = 'Correct!';
              feedbackClass += ' text-green-500';
            } else {
              selectClass += ' border-red-500';
              feedbackMessage = `Incorrect. The correct answer was: ${submittedAnswer.correctAnswer}`;
              feedbackClass += ' text-red-500';
            }
          }

          const options = allOptions.map((item: string) =>
            `<option value="${item}" ${submittedAnswer?.value === item ? 'selected' : ''}>${item}</option>`
          ).join('');

          dropdownIndex++;

          return `
            <select
              id="${elementId}"
              data-correct-answer="${label}"
              class="${selectClass}"
              ${showResults ? 'disabled' : ''}
            >
              <option value="" disabled ${!submittedAnswer?.value ? 'selected' : ''}>Select...</option>
              ${options}
            </select>
            ${submittedAnswer && showResults ? `<span class="${feedbackClass}">${feedbackMessage}</span>` : ''}`;
        } catch (error) {
          console.error('Error parsing dropdown items:', error);
          return match;
        }
      }
    );

    return transformedContent;
  };
  const queryClient = useQueryClient();

  const deleteMutation = useMutation({
    mutationFn: async (sectionId: number) => {
      const response = await fetch(`/api/sections/${sectionId}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || 'Failed to delete section');
      }

      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/quizzes/${id}/share`] });
      toast({
        title: "Success",
        description: "Section deleted successfully",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete section",
        variant: "destructive",
      });
    },
  });

  const handleRetakeQuiz = () => {
    // Reset all quiz-related states
    setShowResults(false);
    setIsStarted(false);
    setQuizScore(null);
    setSectionAnswers({});
    setCurrentSectionIndex(0);
    setTimeRemaining(QUIZ_DURATION);
    setTimeSpent(QUIZ_DURATION);
    isSubmitted.current = false;
  };

  if (isLoading) {
    return (
      <div className="container mx-auto p-4 max-w-5xl flex items-center justify-center min-h-[500px]">
        <Loader2 className="w-8 h-8 animate-spin text-gray-500" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="container mx-auto p-4 max-w-5xl">
        <Card className="p-6 bg-red-50 border-red-200">
          <h2 className="text-lg font-semibold text-red-700">Error</h2>
          <p className="text-red-600">{(error as Error).message}</p>
        </Card>
      </div>
    );
  }

  const handleStartQuiz = () => {
    setIsStarted(true);
    setIsTimerRunning(true);
    setTimeRemaining(QUIZ_DURATION);
  };

  if (!isStarted) {
    return (
      <div className="container mx-auto p-4 max-w-5xl">
        <Card>
          <CardContent className="pt-6">
            <h1 className="text-2xl font-bold mb-4">{data?.quiz.title}</h1>
            <div className="space-y-4">
              <div>
                <p className="mb-2">Please enter your name:</p>
                <Input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Your name"
                  className="max-w-xs"
                />
              </div>

              <div>
                <p className="mb-2">Select a page to complete:</p>
                <Select
                  value={selectedPageId?.toString()}
                  onValueChange={(value) => setSelectedPageId(parseInt(value))}
                >
                  <SelectTrigger className="max-w-xs">
                    <SelectValue placeholder="Choose a page" />
                  </SelectTrigger>
                  <SelectContent>
                    {data?.quiz.pages.map((page) => (
                      <SelectItem key={page.id} value={page.id.toString()}>
                        {page.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="text-sm text-gray-600 mb-4">
                <Clock className="inline-block mr-2 h-4 w-4" />
                Time limit: {formatTime(QUIZ_DURATION)}
              </div>

              <Button
                onClick={handleStartQuiz}
                disabled={!username.trim() || !selectedPageId}
              >
                Start Page
              </Button>
            </div>
          </CardContent>
        </Card>

      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 max-w-5xl">
      <Card>
        <CardContent className="pt-6">
          {/* Timer UI - Only show if quiz is not submitted */}
          {!showResults && !isSubmitted.current && (
            <div className="fixed top-20 right-6 z-50 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 shadow-lg rounded-lg p-4 border">
              <QuizTimer
                duration={10}
                breakInterval={10}
                breakDuration={5}
                onTimeUp={() => {
                  if (!isSubmitted.current) {
                    toast({
                      title: "Time's Up!",
                      description: "Your answers have been submitted.",
                      variant: "destructive",
                    });
                    handleSubmitQuiz();
                  }
                }}
              />
            </div>
          )}

          <div className="flex justify-between items-center mb-4">
            <div>
              <h1 className="text-2xl font-bold">{data?.quiz.title}</h1>
              <p className="text-gray-500">Taking quiz as: {username}</p>
            </div>
            <div className="text-right">
              <h2 className="font-semibold">{currentPage?.title}</h2>
              <p className="text-sm text-gray-500">
                Section {currentSectionIndex + 1} of {currentPage?.sections.length}
              </p>
            </div>
          </div>

          {showResults && quizScore && currentPage && (
            <Card className="mb-6 border-2 border-primary">
              <CardContent className="pt-6">
                <div className="flex justify-between items-start mb-6">
                  <div>
                    <h3 className="text-xl font-semibold mb-2">Results for {currentPage.title}</h3>
                    <div className="space-y-2">
                      <div className="text-lg">
                        Score: {quizScore.score}/{quizScore.total} ({Math.round((quizScore.score / quizScore.total) * 100)}%)
                      </div>
                      <div className="text-sm text-gray-600">
                        Time taken: {Math.floor(timeSpent / 60)}:{(timeSpent % 60).toString().padStart(2, '0')}
                      </div>
                    </div>
                  </div>
                  <Button
                    onClick={handleRetakeQuiz}
                    variant="outline"
                    className="flex items-center gap-2"
                  >
                    <Clock className="w-4 h-4" />
                    Retake Quiz
                  </Button>
                </div>
                <div className="space-y-6">
                  {currentPage.sections.map((section) => {
                    const currentSectionAnswers = sectionAnswers[section.id] || {};
                    const sectionScore = {
                      correct: Object.values(currentSectionAnswers).filter((a) => a.isCorrect).length,
                      total: Object.values(currentSectionAnswers).length,
                    };
                    return (
                      <div key={section.id} className="border-t pt-4">
                        <h4 className="font-medium mb-2">
                          {section.title} - Score: {sectionScore.correct}/{sectionScore.total}
                        </h4>
                        <div
                          className="prose max-w-none"
                          data-section-id={section.id}
                          dangerouslySetInnerHTML={{ __html: transformContent(section.content, section.id) }}
                        />
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          )}

          {currentPage && currentSection && !showResults && (
            <div>
              <div className="flex items-center justify-center gap-2 mb-6">
                {currentPage.sections.map((section, index) => (
                  <button
                    key={section.id}
                    onClick={() => setCurrentSectionIndex(index)}
                    className={`w-8 h-8 rounded-full flex items-center justify-center border-2 transition-colors
                      ${currentSectionIndex === index
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'border-gray-300 hover:border-gray-400'}`}
                    disabled={showResults}
                  >
                    {index + 1}
                  </button>
                ))}
              </div>

              <div className="mb-6">
                <h3 className="text-lg font-medium mb-2">{currentSection.title}</h3>
                <div
                  className="prose max-w-none"
                  data-section-id={currentSection.id}
                  dangerouslySetInnerHTML={{ __html: transformContent(currentSection.content, currentSection.id) }}
                />
              </div>

              <div className="flex justify-between mt-8">
                <Button
                  variant="outline"
                  onClick={() => navigateSection('prev')}
                  disabled={currentSectionIndex <= 0}
                  className="flex items-center gap-2"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Previous Section
                </Button>

                <Button
                  onClick={currentSectionIndex === currentPage.sections.length - 1
                    ? handleSubmitQuiz
                    : handleSubmitSection}
                  className="flex items-center gap-2"
                >
                  <CheckCircle className="w-4 h-4" />
                  {currentSectionIndex === currentPage.sections.length - 1 ? 'Submit Page' : 'Next Section'}
                </Button>

                {currentSectionIndex < currentPage.sections.length - 1 && (
                  <Button
                    variant="outline"
                    onClick={() => navigateSection('next')}
                    className="flex items-center gap-2"
                  >
                    Next Section
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

    </div>
  );
}