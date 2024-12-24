import { useState, useRef, useEffect } from 'react';
import { Editor as TinyMCEEditor } from '@tinymce/tinymce-react';
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Eye, Save, Edit2, CheckCircle } from 'lucide-react';
import { useToast } from "@/hooks/use-toast";
import { useMutation } from '@tanstack/react-query';

export function Editor() {
  const [content, setContent] = useState('');
  const [isPreview, setIsPreview] = useState(false);
  const [isEditorReady, setIsEditorReady] = useState(false);
  const [quizScore, setQuizScore] = useState<{ score: number, total: number } | null>(null);
  const [currentQuizId, setCurrentQuizId] = useState<number | null>(null);
  const editorRef = useRef<any>(null);
  const { toast } = useToast();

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
          userId: 1, // In a real app, this would be the logged-in user's ID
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
    const answers: { value: string; isCorrect: boolean }[] = [];

    selects.forEach(select => {
      const correctAnswer = (select as HTMLSelectElement).getAttribute('data-correct-answer');
      const selectedValue = (select as HTMLSelectElement).value;
      const isCorrect = selectedValue === correctAnswer;

      answers.push({
        value: selectedValue,
        isCorrect,
        correctAnswer,
      });

      // Remove all existing state classes first
      select.classList.remove('border-yellow-500', 'border-green-500', 'border-red-500');

      // Add the appropriate class based on the state
      if (selectedValue === '') {
        select.classList.add('border-2', 'border-yellow-500');
      } else if (isCorrect) {
        select.classList.add('border-2', 'border-green-500');
        score++;
      } else {
        select.classList.add('border-2', 'border-red-500');
      }

      // Add a tooltip or feedback message
      const feedbackSpan = document.createElement('span');
      feedbackSpan.className = 'ml-2 text-sm';
      if (selectedValue === '') {
        feedbackSpan.textContent = 'Please select an answer';
        feedbackSpan.className += ' text-yellow-500';
      } else if (isCorrect) {
        feedbackSpan.textContent = 'Correct!';
        feedbackSpan.className += ' text-green-500';
      } else {
        feedbackSpan.textContent = `Incorrect. The correct answer was: ${correctAnswer}`;
        feedbackSpan.className += ' text-red-500';
      }

      // Remove any existing feedback span
      const existingFeedback = select.nextElementSibling;
      if (existingFeedback && existingFeedback.tagName === 'SPAN') {
        existingFeedback.remove();
      }
      select.parentNode?.insertBefore(feedbackSpan, select.nextSibling);
    });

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
      const currentContent = editorRef.current.getContent();
      if (!isPreview) {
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

    transformedContent = transformedContent.replace(
      /<dropdown items="(.*?)"(?:\s+randomize="(\d*)")?\s*>(.*?)<\/dropdown>/g,
      (match, itemsStr, randomize, label) => {
        try {
          const decodedItemsStr = itemsStr
            .replace(/&quot;/g, '"')
            .replace(/&apos;/g, "'")
            .replace(/&amp;/g, '&');

          console.log('Attempting to parse items:', decodedItemsStr);
          const items = JSON.parse(decodedItemsStr);

          if (!Array.isArray(items)) {
            console.error('Items is not an array:', items);
            return match;
          }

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

          const options = allOptions.map((item: string) => 
            `<option value="${item}">${item}</option>`
          ).join('');

          return `<div class="my-2">
            <select 
              data-correct-answer="${label}" 
              class="border-2 border-gray-300 rounded px-2 py-1 mx-1 transition-colors duration-200 min-w-[200px]"
            >
              <option value="" disabled selected>Select an option...</option>
              ${options}
            </select>
          </div>`;
        } catch (error) {
          console.error('Error parsing dropdown items:', error);
          console.log('Original items string:', itemsStr);
          return match;
        }
      }
    );

    return transformedContent;
  };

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
              <Save className="w-4 h-4" />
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
                  Score: {quizScore.score}/{quizScore.total} ({Math.round((quizScore.score/quizScore.total) * 100)}%)
                </div>
              )}
              <Button
                onClick={handleSubmitQuiz}
                className="flex items-center gap-2"
                disabled={saveAttemptMutation.isPending || !currentQuizId}
              >
                <CheckCircle className="w-4 h-4" />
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
              plugins: "link lists image media table makegap makedropdown wordlistblock makeworddrop code fullscreen searchreplace accordion pagebreak codesample ",
              toolbar1: "undo redo | bold italic underline forecolor | fontsize | bullist numlist | link image media | table ",
              toolbar2: "wordlistblock makeworddrop makegap fullscreen code searchreplace accordion pagebreak codesample makedropdown",
              content_css: "/tinymce/css/tinymce.css",
              extended_valid_elements: "cloze[alternatives],dropdown[items|randomize],worddrop[list]",
              menubar: false,
              content_style: 'body { font-family:Helvetica,Arial,sans-serif; font-size:14px }',
              skin: "oxide",
              promotion: false,
              codesample_languages: [
                { text: 'HTML/XML', value: 'markup' },
                { text: 'JavaScript', value: 'javascript' },
                { text: 'CSS', value: 'css' },
                { text: 'PHP', value: 'php' },
                { text: 'Ruby', value: 'ruby' },
                { text: 'Python', value: 'python' },
                { text: 'Java', value: 'java' },
                { text: 'C', value: 'c' },
                { text: 'C#', value: 'csharp' },
                { text: 'C++', value: 'cpp' }
              ],
            }}
          />
        )}
      </Card>
    </div>
  );
}