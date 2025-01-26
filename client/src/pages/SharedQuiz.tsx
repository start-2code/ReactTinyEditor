import { useState } from "react";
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

  const transformContent = (htmlContent: string) => {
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

          const allOptions = [...items];
          if (!allOptions.includes(label)) {
            allOptions.push(label);
          }

          if (randomize) {
            for (let i = allOptions.length - 1; i > 0; i--) {
              const j = Math.floor(Math.random() * (i + 1));
              [allOptions[i], allOptions[j]] = [allOptions[j], allOptions[i]];
            }
          }

          const elementId = `quiz-select-${dropdownIndex}`;
          const sectionId = Number(id); // Use the quiz ID since we're showing all sections
          const submittedAnswer = sectionAnswers[sectionId]?.[elementId];

          let selectClass = 'border-2 rounded px-2 py-1 mx-1 transition-all duration-200 inline-block';
          selectClass += submittedAnswer?.value ? ' w-fit' : ' min-w-[160px] max-w-[200px]';

          if (quizScore && submittedAnswer) {
            selectClass += submittedAnswer.isCorrect ? ' border-green-500' : ' border-red-500';
            const feedbackClass = submittedAnswer.isCorrect ? 'text-green-500' : 'text-red-500';
            const feedbackMessage = submittedAnswer.isCorrect 
              ? 'Correct!' 
              : `Incorrect. The correct answer was: ${submittedAnswer.correctAnswer}`;
            
            return `
              <span class="quiz-answer-container inline-flex items-center gap-2">
                <select
                  id="${elementId}"
                  data-correct-answer="${label}"
                  class="${selectClass}"
                  disabled
                >
                  <option value="" disabled ${!submittedAnswer?.value ? 'selected' : ''}>Select...</option>
                  ${options}
                </select>
                <span class="ml-2 ${feedbackClass}">${feedbackMessage}</span>
              </span>
            `;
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
              onChange={() => {}}  ${submittedAnswer ? 'disabled' : ''}
            >
              <option value="" disabled ${!submittedAnswer?.value ? 'selected' : ''}>Select...</option>
              ${options}
            </select>
            ${submittedAnswer ? 
              `<span class="ml-2 text-sm ${submittedAnswer.isCorrect ? 'text-green-500' : 'text-red-500'}">
                ${submittedAnswer.isCorrect ? 'Correct!' : `Incorrect. The correct answer was: ${submittedAnswer.correctAnswer}`}
              </span>` 
              : ''}`;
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
    const quizId = Number(id);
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
      page.sections.forEach(section => {
        const sectionContainer = document.querySelector(`[data-section-id="${section.id}"]`);
        if (!sectionContainer) return;

        const selects = sectionContainer.querySelectorAll('select[data-correct-answer]');
        const sectionAnswers: Record<string, { value: string; isCorrect: boolean; correctAnswer: string }> = {};

        selects.forEach((select) => {
          const elementId = select.id;
          const correctAnswer = select.getAttribute('data-correct-answer');
          const selectedValue = (select as HTMLSelectElement).value;
          const isCorrect = selectedValue === correctAnswer;

          if (isCorrect) totalScore++;
          totalQuestions++;

          sectionAnswers[elementId] = {
            value: selectedValue,
            isCorrect,
            correctAnswer: correctAnswer || '',
          };
        });

        newSectionAnswers[section.id] = sectionAnswers;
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
            <div className="mb-4 p-4 bg-gray-50 rounded-lg">
              <h3 className="font-semibold">Quiz Results</h3>
              <p>Your score: {quizScore.score}/{quizScore.total}</p>
            </div>
          )}

          {data?.quiz.pages.map((page) => (
            <div key={page.id} className="mb-8">
              <h2 className="text-xl font-semibold mb-4">{page.title}</h2>
              {page.sections.map((section) => (
                <div key={section.id} className="mb-4" data-section-id={section.id}>
                  <h3 className="text-lg font-medium mb-2">{section.title}</h3>
                  <div 
                    className="prose max-w-none"
                    dangerouslySetInnerHTML={{ __html: transformContent(section.content) }} 
                  />
                </div>
              ))}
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