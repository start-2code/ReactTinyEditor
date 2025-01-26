import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, CheckCircle } from "lucide-react";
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

export function SharedQuiz() {
  const { id } = useParams();
  const [username, setUsername] = useState("");
  const [isStarted, setIsStarted] = useState(false);
  const [quizScore, setQuizScore] = useState<{ score: number; total: number } | null>(null);
  const [sectionAnswers, setSectionAnswers] = useState<Record<number, Record<string, { value: string; isCorrect: boolean; correctAnswer: string }>>>({});
  const [currentSectionId, setCurrentSectionId] = useState<number | null>(null);
  const { toast } = useToast();

  const { data, isLoading, error } = useQuery<{ quiz: Quiz }>({
    queryKey: [`/api/quizzes/${id}/share`],
    enabled: !!id,
  });

  // Function to calculate section scores
  const calculateSectionScore = (sectionId: number) => {
    const sectionData = sectionAnswers[sectionId];
    if (!sectionData) return { correct: 0, total: 0 };

    const correct = Object.values(sectionData).filter(answer => answer.isCorrect).length;
    const total = Object.keys(sectionData).length;
    return { correct, total };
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
          const submittedAnswer = sectionAnswers[sectionId]?.[elementId];

          const allOptions = [...items];
          if (!allOptions.includes(label)) {
            allOptions.push(label);
          }

          // Only randomize if no answers submitted for this section
          if (randomize && !sectionAnswers[sectionId]) {
            for (let i = allOptions.length - 1; i > 0; i--) {
              const j = Math.floor(Math.random() * (i + 1));
              [allOptions[i], allOptions[j]] = [allOptions[j], allOptions[i]];
            }
          }

          let selectClass = 'border-2 rounded px-2 py-1 mx-1 transition-all duration-200 inline-block';
          selectClass += ' min-w-[160px] max-w-[200px]';

          if (submittedAnswer) {
            selectClass += submittedAnswer.isCorrect ? ' border-green-500' : ' border-red-500';
            // After submission, just show the answer with feedback
            return `
              <span class="inline-flex items-center gap-2">
                <span class="${submittedAnswer.isCorrect ? 'text-green-600' : 'text-red-600'} font-medium">
                  ${submittedAnswer.value}
                </span>
                <span class="text-sm ${submittedAnswer.isCorrect ? 'text-green-500' : 'text-red-500'}">
                  ${submittedAnswer.isCorrect 
                    ? '✓ Correct!' 
                    : `✗ Incorrect. The correct answer was: ${submittedAnswer.correctAnswer}`}
                </span>
              </span>`;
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
                ${submittedAnswer ? 'disabled' : ''}
              >
                <option value="" disabled ${!submittedAnswer?.value ? 'selected' : ''}>Select...</option>
                ${options}
              </select>
            </div>`;
        } catch (error) {
          console.error('Error parsing dropdown items:', error);
          return match;
        }
      }
    );

    return transformedContent;
  };

  const handleSubmitQuiz = () => {
    let totalScore = 0;
    let totalQuestions = 0;
    const newSectionAnswers: Record<number, Record<string, { value: string; isCorrect: boolean; correctAnswer: string }>> = {};

    data?.quiz.pages.forEach(page => {
      page.sections.forEach(section => {
        const sectionAnswers: Record<string, { value: string; isCorrect: boolean; correctAnswer: string }> = {};
        const sectionElement = document.querySelector(`[data-section-id="${section.id}"]`);

        if (sectionElement) {
          const selects = sectionElement.querySelectorAll('select[data-correct-answer]');
          selects.forEach((select: Element) => {
            const elementId = select.id;
            const correctAnswer = select.getAttribute('data-correct-answer') || '';
            const selectedValue = (select as HTMLSelectElement).value;
            const isCorrect = selectedValue === correctAnswer;

            if (selectedValue && isCorrect) totalScore++;
            if (selectedValue) totalQuestions++;

            sectionAnswers[elementId] = {
              value: selectedValue,
              isCorrect,
              correctAnswer
            };
          });

          if (Object.keys(sectionAnswers).length > 0) {
            newSectionAnswers[section.id] = sectionAnswers;
          }
        }
      });
    });

    setSectionAnswers(newSectionAnswers);
    setQuizScore({ score: totalScore, total: totalQuestions });

    toast({
      title: "Quiz Submitted",
      description: `Your score: ${totalScore}/${totalQuestions}`,
    });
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

          {quizScore && (
            <Card className="mb-6 border-2 border-primary">
              <CardContent className="pt-6">
                <h3 className="text-xl font-semibold mb-2">Quiz Results</h3>
                <div className="text-lg">
                  Overall Score: {quizScore.score}/{quizScore.total} ({Math.round((quizScore.score/quizScore.total) * 100)}%)
                </div>
              </CardContent>
            </Card>
          )}

          {data?.quiz.pages.map((page) => (
            <div key={page.id} className="mb-8">
              <h2 className="text-xl font-semibold mb-4">{page.title}</h2>
              {page.sections.map((section) => {
                const sectionScore = quizScore ? calculateSectionScore(section.id) : null;
                return (
                  <div key={section.id} className="mb-6" data-section-id={section.id}>
                    <div className="flex justify-between items-center mb-2">
                      <h3 className="text-lg font-medium">{section.title}</h3>
                      {sectionScore && (
                        <span className="text-sm font-medium">
                          Section Score: {sectionScore.correct}/{sectionScore.total}
                        </span>
                      )}
                    </div>
                    <div 
                      className="prose max-w-none"
                      dangerouslySetInnerHTML={{ __html: transformContent(section.content, section.id) }} 
                    />
                  </div>
                );
              })}
            </div>
          ))}

          {!quizScore && (
            <div className="mt-6">
              <Button
                onClick={handleSubmitQuiz}
                className="flex items-center gap-2"
              >
                <CheckCircle className="w-4 h-4" />
                Submit Quiz
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}