import { useState, useRef, useEffect } from 'react';
import { Editor as TinyMCEEditor } from '@tinymce/tinymce-react';
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Eye, Save, Edit2, CheckCircle, Loader2 } from 'lucide-react';
import { useToast } from "@/hooks/use-toast";
import { useMutation, useQuery } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import type { SelectQuiz } from "@db/schema";

interface QuizResponse {
  quiz: SelectQuiz;
}

export function Editor() {
  const [content, setContent] = useState('');
  const [isPreview, setIsPreview] = useState(false);
  const [isEditorReady, setIsEditorReady] = useState(false);
  const [quizScore, setQuizScore] = useState<{ score: number, total: number } | null>(null);
  const [currentQuizId, setCurrentQuizId] = useState<number | null>(null);
  const [submittedAnswers, setSubmittedAnswers] = useState<{
    value: string;
    isCorrect: boolean;
    correctAnswer: string;
    elementId: string;
  }[]>([]);
  const editorRef = useRef<any>(null);
  const { toast } = useToast();
  const [location, setLocation] = useLocation();

  // Extract quiz ID from URL if present
  const quizIdFromUrl = location.startsWith('/quiz/') ? parseInt(location.split('/')[2]) : null;

  // Query to load quiz content if ID is present
  const { data: quizData, isLoading: isLoadingQuiz } = useQuery<QuizResponse>({
    queryKey: ['/api/quizzes/' + quizIdFromUrl],
    enabled: !!quizIdFromUrl,
  });

  // Set content when quiz data is loaded
  useEffect(() => {
    if (quizData?.quiz) {
      setContent(quizData.quiz.content);
      setCurrentQuizId(quizData.quiz.id);
    }
  }, [quizData]);

  useEffect(() => {
    if (isEditorReady && editorRef.current && !isPreview) {
      editorRef.current.setContent(content);
    }
  }, [isEditorReady, content, isPreview]);

  const saveMutation = useMutation({
    mutationFn: async (content: string) => {
      const response = await fetch('/api/quizzes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ content }),
        credentials: 'include',
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || 'Failed to save quiz');
      }

      return response.json();
    },
    onSuccess: (data) => {
      setCurrentQuizId(data.quiz.id);
      toast({
        title: "Success",
        description: "Quiz saved successfully",
      });
      setLocation("/");
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to save quiz",
        variant: "destructive",
      });
    },
  });

  const saveAttemptMutation = useMutation({
    mutationFn: async ({ score, maxScore, answers }: { score: number; maxScore: number; answers: any[] }) => {
      if (!currentQuizId) {
        throw new Error('Please save the quiz first');
      }

      const response = await fetch('/api/quiz-attempts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          quizId: currentQuizId,
          userId: 1, // TODO: Replace with actual user ID
          score,
          maxScore,
          answers,
        }),
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to save quiz attempt');
      }

      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Quiz attempt saved successfully",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleSubmitQuiz = () => {
    if (!currentQuizId) {
      toast({
        title: "Error",
        description: "Please save the quiz first before submitting answers",
        variant: "destructive",
      });
      return;
    }

    const previewContainer = document.querySelector('.preview-container');
    if (!previewContainer) return;

    const selects = previewContainer.querySelectorAll('select[data-correct-answer]');
    let score = 0;
    const total = selects.length;
    const answers: { value: string; isCorrect: boolean; correctAnswer: string; elementId: string }[] = [];

    selects.forEach((select, index) => {
      const elementId = `quiz-select-${index}`;
      select.setAttribute('id', elementId);

      const correctAnswer = (select as HTMLSelectElement).getAttribute('data-correct-answer');
      const selectedValue = (select as HTMLSelectElement).value;
      const isCorrect = selectedValue === correctAnswer;

      answers.push({
        value: selectedValue,
        isCorrect,
        correctAnswer: correctAnswer || '',
        elementId
      });

      if (isCorrect) score++;
    });

    setSubmittedAnswers(answers);
    setQuizScore({ score, total });
    saveAttemptMutation.mutate({ score, maxScore: total, answers });
  };

  const handleSave = () => {
    if (!isEditorReady) {
      toast({
        title: "Error",
        description: "Editor is not ready yet",
        variant: "destructive",
      });
      return;
    }

    if (editorRef.current) {
      const currentContent = editorRef.current.getContent();
      saveMutation.mutate(currentContent);
      setContent(currentContent);
    }
  };

  const togglePreview = () => {
    if (!isEditorReady) {
      toast({
        title: "Error",
        description: "Editor is not ready yet",
        variant: "destructive",
      });
      return;
    }

    if (editorRef.current) {
      if (isPreview) {
        setQuizScore(null);
        setSubmittedAnswers([]);
        editorRef.current.setContent(content);
      } else {
        const currentContent = editorRef.current.getContent();
        setContent(currentContent);
      }
      setIsPreview(!isPreview);
    }
  };

  const transformContent = (htmlContent: string) => {
    let transformedContent = htmlContent.replace(
      /<cloze>(.*?)<\/cloze>/g,
      (_match, text) => `<input type="text" class="border border-gray-300 rounded px-2 py-1 mx-1" placeholder="${text}" />`
    );

    let dropdownIndex = 0;
    transformedContent = transformedContent.replace(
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
          const submittedAnswer = submittedAnswers.find(a => a.elementId === elementId);

          // Base classes without width
          let selectClass = 'border-2 border-gray-300 rounded px-2 py-1 mx-1 transition-colors duration-200 inline-block';

          // Add width classes based on selection state and content
          if (submittedAnswer?.value) {
            // When an answer is selected, use min-width to ensure it doesn't get too small
            selectClass += ' w-auto min-w-[100px]';
          } else {
            // When no answer is selected, use a fixed width
            selectClass += ' w-40';
          }

          let feedbackMessage = '';
          let feedbackClass = 'ml-2 text-sm inline-block';

          if (submittedAnswer) {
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
              ${submittedAnswer ? 'disabled' : ''}
            >
              <option value="" disabled ${!submittedAnswer?.value ? 'selected' : ''}>Select...</option>
              ${options}
            </select>
            ${submittedAnswer ? `<span class="${feedbackClass}">${feedbackMessage}</span>` : ''}`;
        } catch (error) {
          console.error('Error parsing dropdown items:', error);
          return match;
        }
      }
    );

    return transformedContent;
  };

  if (isLoadingQuiz) {
    return (
      <div className="container mx-auto p-4 max-w-5xl flex items-center justify-center min-h-[500px]">
        <Loader2 className="w-8 h-8 animate-spin text-gray-500" />
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 max-w-5xl">
      <Card className="p-6">
        <div className="flex justify-between items-center mb-4">
          <h1 className="text-2xl font-bold">Rich Text Editor</h1>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={togglePreview}
              className="flex items-center gap-2"
              disabled={!isEditorReady || saveMutation.isPending}
            >
              {isPreview ? <Edit2 className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              {isPreview ? 'Edit' : 'Preview'}
            </Button>
            <Button
              onClick={handleSave}
              className="flex items-center gap-2"
              disabled={!isEditorReady || saveMutation.isPending}
            >
              {saveMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              Save
            </Button>
          </div>
        </div>

        {isPreview ? (
          <div className="space-y-4">
            <div
              className="preview-container prose max-w-none"
              dangerouslySetInnerHTML={{ __html: transformContent(content) }}
            />
            <div className="flex justify-between items-center mt-4">
              {quizScore && (
                <div className="text-lg font-medium">
                  Score: {quizScore.score}/{quizScore.total} ({Math.round((quizScore.score / quizScore.total) * 100)}%)
                </div>
              )}
              <Button
                onClick={handleSubmitQuiz}
                className="flex items-center gap-2"
                disabled={saveAttemptMutation.isPending || !currentQuizId || submittedAnswers.length > 0}
              >
                {saveAttemptMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle className="w-4 h-4" />
                )}
                Submit Answers
              </Button>
            </div>
          </div>
        ) : (
          <TinyMCEEditor
            onInit={(evt, editor) => {
              editorRef.current = editor;
              setIsEditorReady(true);
            }}
            initialValue={content}
            init={{
              base_url: '/tinymce',
              height: 500,
              plugins: "link lists image media table makegap makedropdown wordlistblock makeworddrop code fullscreen searchreplace accordion pagebreak codesample",
              toolbar1: "undo redo | bold italic underline forecolor | fontsize | bullist numlist | link image media | table",
              toolbar2: "wordlistblock makeworddrop makegap fullscreen code searchreplace accordion pagebreak codesample makedropdown",
              content_css: "/tinymce/css/tinymce.css",
              extended_valid_elements: "cloze[alternatives],dropdown[items|randomize],worddrop[list]",
              menubar: false,
              content_style: 'body { font-family:Helvetica,Arial,sans-serif; font-size:14px }',
              skin: "oxide",
              promotion: false,
            }}
          />
        )}
      </Card>
    </div>
  );
}