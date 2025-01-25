import { useState, useRef, useEffect } from 'react';
import { Editor as TinyMCEEditor } from '@tinymce/tinymce-react';
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Eye, Save, Edit2, CheckCircle, Loader2, Wand2 } from 'lucide-react';
import { useToast } from "@/hooks/use-toast";
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import type { SelectQuiz } from "@db/schema";
import OpenAI from 'openai';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useParams } from "wouter";

// Initialize OpenAI client with proper environment variable access
const openai = new OpenAI({
  apiKey: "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",
  dangerouslyAllowBrowser: true
});

interface QuizResponse {
  quiz: SelectQuiz;
}

export function Editor() {
  const queryClient = useQueryClient();
  const [content, setContent] = useState('');
  const [isPreview, setIsPreview] = useState(false);
  const [isEditorReady, setIsEditorReady] = useState(false);
  const [quizScore, setQuizScore] = useState<{ score: number, total: number } | null>(null);
  const [currentQuizId, setCurrentQuizId] = useState<number | null>(null);
  const [isSaveDialogOpen, setSaveDialogOpen] = useState(false);
  const [isGenerateDialogOpen, setGenerateDialogOpen] = useState(false);
  const [quizTitle, setQuizTitle] = useState('');
  const [quizSubject, setQuizSubject] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [submittedAnswers, setSubmittedAnswers] = useState<{
    value: string;
    isCorrect: boolean;
    correctAnswer: string;
    elementId: string;
  }[]>([]);
  const editorRef = useRef<any>(null);
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const { id } = useParams();
  // Query to load quiz content if ID is present
  const { data: quizData, isLoading: isLoadingQuiz } = useQuery<QuizResponse>({
    
    queryKey: [`/api/quizzes/${id}`],
    //enabled: !!quizId,
  });

  // Set content when quiz data is loaded or clear it for new quiz
  useEffect(() => {
    if (quizData?.quiz) {
      setContent(quizData.quiz.content);
      setQuizTitle(quizData.quiz.title || '');
      setCurrentQuizId(quizData.quiz.id);
    } else if (!currentQuizId) {
      // Clear content for new quiz
      setContent('');
      setQuizTitle('');
      setCurrentQuizId(null);
    }
  }, [quizData, currentQuizId]);

  useEffect(() => {
    if (isEditorReady && editorRef.current && !isPreview) {
      editorRef.current.setContent(content);
    }
  }, [isEditorReady, content, isPreview]);

  const generateQuizContent = async () => {
    if (!quizSubject) {
      toast({
        title: "Error",
        description: "Please enter a subject for the quiz",
        variant: "destructive",
      });
      return;
    }

    setIsGenerating(true);
    try {
      const prompt = `Create an educational quiz about "${quizSubject}". The quiz should have 2 paragraphs of 10-15 sentences, with each sentence with one word that needs to be completed by the student. For each missing word:
      
      1. Provide 3 plausible but incorrect alternatives
      2. Format the output in HTML with <dropdown> tags
      3. Place the correct answer inside the <dropdown> tag
      4. Place the incorrect alternatives in the items attribute as a JSON array
      5. Add randomize="1" attribute to randomize options
      6. Generate an image represetative of the quizSubject and insert it in the image tag as show below:

      Example format:
      <p><img src="image" alt="" width="223" height="204"></p>
      <p>The capital of France is <dropdown items="[&quot;London&quot;,&quot;Berlin&quot;,&quot;Madrid&quot;]" randomize="1">Paris</dropdown>.</p>`;

      const response = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [{ role: "user", content: prompt }],
      });

      const generatedContent = response.choices[0].message.content;
      if (generatedContent && editorRef.current) {
        editorRef.current.setContent(generatedContent);
        setContent(generatedContent);
        setGenerateDialogOpen(false);
        toast({
          title: "Success",
          description: "Quiz content generated successfully",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to generate quiz content: " + (error as Error).message,
        variant: "destructive",
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const saveMutation = useMutation({
    mutationFn: async ({ content, title }: { content: string, title: string }) => {
      const response = await fetch('/api/quizzes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ content, title }),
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
      queryClient.invalidateQueries({ queryKey: ['/api/quizzes'] });
      toast({
        title: "Success",
        description: "Quiz saved successfully",
      });
      setSaveDialogOpen(false);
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
      setContent(currentContent);
      setSaveDialogOpen(true);
    }
  };

  const handleSaveConfirm = () => {
    if (!quizTitle.trim()) {
      toast({
        title: "Error",
        description: "Please enter a title for the quiz",
        variant: "destructive",
      });
      return;
    }
    saveMutation.mutate({ content, title: quizTitle });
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

          // Base classes for consistent styling
          let selectClass = 'border-2 rounded px-2 py-1 mx-1 transition-all duration-200 inline-block';

          // Width adjustment based on content
          selectClass += submittedAnswer?.value
            ? ' w-fit' // Let the width fit the content naturally
            : ' min-w-[160px] max-w-[200px]'; // Reasonable constraints for empty state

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
          <h1 className="text-2xl font-bold">
            {currentQuizId ? 'Edit Quiz' : 'Create New Quiz'}
          </h1>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => setGenerateDialogOpen(true)}
              className="flex items-center gap-2"
              disabled={!isEditorReady || isGenerating}
            >
              {isGenerating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Wand2 className="w-4 h-4" />
              )}
              Generate
            </Button>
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

        {/* Generate Dialog */}
        <Dialog open={isGenerateDialogOpen} onOpenChange={setGenerateDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Generate Quiz Content</DialogTitle>
              <DialogDescription>
                Enter a subject to automatically generate quiz content using AI
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="quiz-subject" className="text-right">
                  Subject
                </Label>
                <Textarea
                  id="quiz-subject"
                  value={quizSubject}
                  onChange={(e) => setQuizSubject(e.target.value)}
                  className="col-span-3"
                  placeholder="Enter the quiz subject or topic..."
                  rows={3}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setGenerateDialogOpen(false)}>
                Cancel
              </Button>
              <Button onClick={generateQuizContent} disabled={isGenerating}>
                {isGenerating ? (
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                ) : null}
                Generate Content
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Save Dialog */}
        <Dialog open={isSaveDialogOpen} onOpenChange={setSaveDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Save Quiz</DialogTitle>
              <DialogDescription>
                Enter a title for your quiz before saving.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="quiz-title" className="text-right">
                  Title
                </Label>
                <Input
                  id="quiz-title"
                  value={quizTitle}
                  onChange={(e) => setQuizTitle(e.target.value)}
                  className="col-span-3"
                  placeholder="Enter quiz title..."
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setSaveDialogOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleSaveConfirm} disabled={saveMutation.isPending}>
                {saveMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                ) : null}
                Save Quiz
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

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