import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useParams } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, CheckCircle, ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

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
  const [isStarted, setIsStarted] = useState(false);
  const [quizScore, setQuizScore] = useState<{ score: number; total: number } | null>(null);
  const [sectionAnswers, setSectionAnswers] = useState<Record<number, SectionAnswers>>({});
  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const [currentSectionIndex, setCurrentSectionIndex] = useState(0);
  const [showResults, setShowResults] = useState(false);
  const { toast } = useToast();

  const { data, isLoading, error } = useQuery<{ quiz: Quiz }>({
    queryKey: [`/api/quizzes/${id}/share`],
    enabled: !!id,
  });

  const currentPage = data?.quiz.pages[currentPageIndex];
  const currentSection = currentPage?.sections[currentSectionIndex];

  const navigateSection = (direction: 'prev' | 'next') => {
    if (!currentPage) return;

    if (direction === 'next' && currentSectionIndex < currentPage.sections.length - 1) {
      setCurrentSectionIndex(prev => prev + 1);
    } else if (direction === 'prev' && currentSectionIndex > 0) {
      setCurrentSectionIndex(prev => prev - 1);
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
        correctAnswer
      };
    });

    return answers;
  };

  const handleSubmitSection = () => {
    const answers = collectCurrentSectionAnswers();
    if (!answers || !currentSection) return;

    setSectionAnswers(prev => ({
      ...prev,
      [currentSection.id]: answers
    }));

    if (currentSectionIndex < (currentPage?.sections.length || 0) - 1) {
      navigateSection('next');
    }
  };

  const handleSubmitQuiz = () => {
    const finalAnswers = collectCurrentSectionAnswers();
    if (!finalAnswers || !currentSection) return;

    const allAnswers = {
      ...sectionAnswers,
      [currentSection.id]: finalAnswers
    };

    let totalScore = 0;
    let totalQuestions = 0;

    Object.values(allAnswers).forEach(sectionData => {
      Object.values(sectionData).forEach(answer => {
        if (answer.isCorrect) totalScore++;
        totalQuestions++;
      });
    });

    setQuizScore({ score: totalScore, total: totalQuestions });
    setSectionAnswers(allAnswers);
    setShowResults(true);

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

          if (randomize && !submittedAnswer) {
            for (let i = allOptions.length - 1; i > 0; i--) {
              const j = Math.floor(Math.random() * (i + 1));
              [allOptions[i], allOptions[j]] = [allOptions[j], allOptions[i]];
            }
          }

          let selectClass = 'border-2 rounded px-2 py-1 mx-1 transition-all duration-200 inline-block';
          selectClass += ' min-w-[160px] max-w-[200px]';

          if (showResults && submittedAnswer) {
            selectClass += submittedAnswer.isCorrect ? ' border-green-500' : ' border-red-500';
          }

          const options = allOptions.map((item: string) =>
            `<option value="${item}" ${submittedAnswer?.value === item ? 'selected' : ''}>${item}</option>`
          ).join('');

          dropdownIndex++;

          return `
            <div class="inline-flex items-center gap-2 mb-2">
              <select
                id="${elementId}"
                data-correct-answer="${label}"
                class="${selectClass}"
                ${showResults ? 'disabled' : ''}
              >
                <option value="" disabled ${!submittedAnswer?.value ? 'selected' : ''}>Select...</option>
                ${options}
              </select>
              ${showResults && submittedAnswer ? `
                <span class="ml-2 text-sm ${submittedAnswer.isCorrect ? 'text-green-500' : 'text-red-500'}">
                  ${submittedAnswer.isCorrect 
                    ? '✓ Correct!' 
                    : `✗ (${submittedAnswer.correctAnswer}) `}
                </span>
              ` : ''}
            </div>`;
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

  if (!isStarted) {
    return (
      <div className="container mx-auto p-4 max-w-5xl">
        <Card>
          <CardContent className="pt-6">
            <h1 className="text-2xl font-bold mb-4">{data?.quiz.title}</h1>
            <p className="mb-4">Please enter your name to start the quiz:</p>
            <div className="flex gap-2">
              <Input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Your name"
                className="max-w-xs"
              />
              <Button
                onClick={() => setIsStarted(true)}
                disabled={!username.trim()}
              >
                Start Quiz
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
          <h1 className="text-2xl font-bold mb-4">{data?.quiz.title}</h1>
          <p className="text-gray-500 mb-4">Taking quiz as: {username}</p>

          {showResults && quizScore && (
            <Card className="mb-6 border-2 border-primary">
              <CardContent className="pt-6">
                <h3 className="text-xl font-semibold mb-2">Quiz Results</h3>
                <div className="text-lg mb-4">
                  Overall Score: {quizScore.score}/{quizScore.total} ({Math.round((quizScore.score/quizScore.total) * 100)}%)
                </div>
                {data?.quiz.pages.map(page => (
                  <div key={page.id} className="mt-4">
                    <h4 className="font-medium">{page.title}</h4>
                    {page.sections.map(section => {
                      const currentSectionAnswers = sectionAnswers[section.id] || {};
                      const sectionScore = {
                        correct: Object.values(currentSectionAnswers).filter(a => a.isCorrect).length,
                        total: Object.values(currentSectionAnswers).length
                      };
                      return (
                        <div key={section.id} className="mb-6">
                          <div className="ml-4 text-sm text-gray-600 mb-2">
                            {section.title}: {sectionScore.correct}/{sectionScore.total}
                          </div>
                          <div 
                            className="ml-4 prose max-w-none"
                            data-section-id={section.id}
                            dangerouslySetInnerHTML={{ __html: transformContent(section.content, section.id) }} 
                          />
                        </div>
                      );
                    })}
                  </div>
                ))}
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
              <div className="flex justify-between items-center mb-4">
                <div className="flex items-center gap-4">
                  <h2 className="text-xl font-semibold">{currentPage.title}</h2>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => {
                      if (confirm('Are you sure you want to delete this section?')) {
                        deleteMutation.mutate(currentSection.id);
                      }
                    }}
                    disabled={deleteMutation.isPending}
                    className="flex items-center gap-2"
                  >
                    {deleteMutation.isPending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                    Delete Section
                  </Button>
                </div>
                <div className="flex items-center gap-2">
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
                    variant="outline"
                    onClick={() => navigateSection('next')}
                    disabled={currentSectionIndex >= currentPage.sections.length - 1}
                    className="flex items-center gap-2"
                  >
                    Next Section
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              </div>

              <div key={currentSection.id} data-section-id={currentSection.id}>
                <h3 className="text-lg font-medium mb-2">{currentSection.title}</h3>
                <div 
                  className="prose max-w-none mb-4"
                  dangerouslySetInnerHTML={{ __html: transformContent(currentSection.content, currentSection.id) }} 
                />

                <div className="flex justify-end mt-4">
                  <Button
                    onClick={currentSectionIndex === currentPage.sections.length - 1 
                      ? handleSubmitQuiz 
                      : handleSubmitSection}
                    className="flex items-center gap-2"
                  >
                    <CheckCircle className="w-4 h-4" />
                    {currentSectionIndex === currentPage.sections.length - 1 ? 'Submit Quiz' : 'Next Section'}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}