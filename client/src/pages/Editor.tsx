import { useState, useRef, useEffect } from 'react';
import { Editor as TinyMCEEditor } from '@tinymce/tinymce-react';
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Eye, Save, Edit2, CheckCircle, Loader2, Plus, ChevronLeft, ChevronRight, Wand2, Trash2, GripVertical } from 'lucide-react';
import { useToast } from "@/hooks/use-toast";
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import type { SelectQuiz } from "@db/schema";
import { DragDropContext, Droppable, Draggable } from 'react-beautiful-dnd';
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
import { useParams } from "wouter";
import { Textarea } from "@/components/ui/textarea";
import OpenAI from 'openai';

// Initialize OpenAI client with proper environment variable access
const openai = new OpenAI({
  apiKey: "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",
  dangerouslyAllowBrowser: true
});


interface Page {
  id: number;
  title: string;
  sections: Section[];
  orderIndex: number;
}

interface Section {
  id: number;
  title: string;
  content: string;
  orderIndex: number;
  pageId: number;
}

interface QuizResponse {
  quiz: SelectQuiz & {
    pages: Page[];
  };
}

export function Editor() {
  const queryClient = useQueryClient();
  const [content, setContent] = useState('');
  const [currentPage, setCurrentPage] = useState<Page | null>(null);
  const [currentSection, setCurrentSection] = useState<Section | null>(null);
  const [isPreview, setIsPreview] = useState(false);
  const [isEditorReady, setIsEditorReady] = useState(false);
  const [quizScore, setQuizScore] = useState<{ score: number, total: number, pageScores: Record<number, number>, sectionScores: Record<number, number> } | null>(null);
  const [currentQuizId, setCurrentQuizId] = useState<number | null>(null);
  const [isPageDialogOpen, setPageDialogOpen] = useState(false);
  const [isSectionDialogOpen, setSectionDialogOpen] = useState(false);
  const [pageTitle, setPageTitle] = useState('');
  const [sectionTitle, setSectionTitle] = useState('');
  const [quizTitle, setQuizTitle] = useState('');
  const [isQuizTitleEditing, setIsQuizTitleEditing] = useState(false);
  const [quizTitleInput, setQuizTitleInput] = useState('');
  const editorRef = useRef<any>(null);
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [isGenerating, setIsGenerating] = useState(false);
  const [quizSubject, setQuizSubject] = useState('');
  const [isGenerateDialogOpen, setGenerateDialogOpen] = useState(false);
  const [isGenerateMCQDialogOpen, setGenerateMCQDialogOpen] = useState(false);

  const { id } = useParams();
  const [sectionAnswers, setSectionAnswers] = useState<Record<number, {
    value: string;
    isCorrect: boolean;
    correctAnswer: string;
    elementId: string;
  }[]>>({});

  // Query to load quiz content if ID is present
  const { data: quizData, isLoading: isLoadingQuiz } = useQuery<QuizResponse>({
    queryKey: [`/api/quizzes/${id}`],
    enabled: !!id,
  });
  // Ref to measure text width
  const spanRef = useRef<HTMLSpanElement>(null);
  let longestOption = 0;

  const [selectWidth, setSelectWidth] = useState("auto");

  // Measure text width when component mounts
  useEffect(() => {
    if (spanRef.current) {
      setSelectWidth(`${spanRef.current.offsetWidth + 10}px`); // +20 for padding
    }
  }, [longestOption]);

  // Update quiz data when it changes
  useEffect(() => {
    if (quizData?.quiz) {
      setQuizTitle(quizData.quiz.title || '');
      setQuizTitleInput(quizData.quiz.title || '');
      setCurrentQuizId(quizData.quiz.id);

      // Handle page state updates
      if (quizData.quiz.pages && quizData.quiz.pages.length > 0) {
        // If we have a current page, try to find it in the new data
        if (currentPage) {
          const updatedPage = quizData.quiz.pages.find(p => p.id === currentPage.id);
          if (updatedPage) {
            setCurrentPage(updatedPage);
          } else {
            // If current page not found, set to first page
            setCurrentPage(quizData.quiz.pages[0]);
          }
        } else {
          // No current page selected, set to first page
          setCurrentPage(quizData.quiz.pages[0]);
        }
      } else {
        // No pages in the quiz
        setCurrentPage(null);
      }
    }
  }, [quizData, currentQuizId]);

  useEffect(() => {
    if (currentSection?.content) {
      setContent(currentSection.content);
    } else if (!currentSection) {
      setContent('');
      setCurrentQuizId(null);
    }
  }, [currentSection]);

  // Page creation mutation
  const pageCreateMutation = useMutation({
    mutationFn: async (title: string) => {
      if (!currentQuizId) throw new Error('No quiz selected');

      const response = await fetch('/api/pages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, quizId: currentQuizId }),
        credentials: 'include',
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || 'Failed to create page');
      }

      return response.json();
    },
    onSuccess: (data) => {
      // Update the quiz data in cache
      queryClient.setQueryData([`/api/quizzes/${currentQuizId}`], { quiz: data.quiz });

      // Set the current page to the newly created one
      if (data.quiz?.pages?.length > 0) {
        // Find the newly created page
        const newPage = data.quiz.pages.find(p => p.id === data.page.id);
        if (newPage) {
          setCurrentPage(newPage);
        }
      }

      setPageDialogOpen(false);
      toast({
        title: "Success",
        description: "Page created successfully",
      });

      // Force a refetch to ensure we have the latest data
      queryClient.invalidateQueries({ queryKey: [`/api/quizzes/${currentQuizId}`] });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create page",
        variant: "destructive",
      });
    },
  });

  const saveMutation = useMutation({
    mutationFn: async ({ content, title }: { content: string; title: string }) => {
      if (!currentQuizId) {
        // Save new quiz
        const response = await fetch('/api/quizzes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: '', title }),
          credentials: 'include',
        });

        if (!response.ok) throw new Error(await response.text());
        return response.json();
      } else if (currentSection) {
        // Update section content
        const response = await fetch(`/api/sections/${currentSection.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content, title: currentSection.title }),
          credentials: 'include',
        });

        if (!response.ok) throw new Error(await response.text());
        return response.json();
      }
    },
    onSuccess: (data) => {
      if (!currentQuizId) {
        const newQuizId = data.quiz.id;
        setCurrentQuizId(newQuizId);
        // Redirect to the specific quiz editor route
        setLocation(`/quiz/${newQuizId}`);
      }
      queryClient.invalidateQueries({ queryKey: [`/api/quizzes/${currentQuizId}`] });
      toast({
        title: "Success",
        description: "Saved successfully",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to save",
        variant: "destructive",
      });
    },
  });

  const sectionCreateMutation = useMutation({
    mutationFn: async (title: string) => {
      if (!currentPage) throw new Error('No page selected');

      const response = await fetch('/api/sections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, pageId: currentPage.id }),
        credentials: 'include',
      });

      if (!response.ok) throw new Error(await response.text());
      return response.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: [`/api/quizzes/${currentQuizId}`] });
      setCurrentSection(data.section);
      setSectionDialogOpen(false);
      toast({
        title: "Success",
        description: "Section created successfully",
      });
    },
  });

  // Adding delete mutation after the existing mutations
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
      queryClient.invalidateQueries({ queryKey: [`/api/quizzes/${currentQuizId}`] });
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

  // Add reorder mutation
  const reorderMutation = useMutation({
    mutationFn: async ({ sectionId, newIndex }: { sectionId: number; newIndex: number }) => {
      const response = await fetch(`/api/sections/${sectionId}/reorder`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newIndex }),
        credentials: 'include',
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || 'Failed to reorder section');
      }

      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/quizzes/${currentQuizId}`] });
      toast({
        title: "Success",
        description: "Section order updated",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to reorder section",
        variant: "destructive",
      });
    },
  });

  const handleSaveQuizTitle = () => {
    if (!quizTitleInput.trim()) {
      toast({
        title: "Error",
        description: "Quiz title cannot be empty",
        variant: "destructive",
      });
      return;
    }
    setQuizTitle(quizTitleInput);
    setIsQuizTitleEditing(false);

    if (!currentQuizId) {
      saveMutation.mutate(
        { content: '', title: quizTitleInput },
        {
          onSuccess: (data) => {
            setCurrentQuizId(data.quiz.id);
            toast({
              title: "Success",
              description: "Quiz created successfully",
            });
          }
        }
      );
    }
  };

  // Update page creation handling
  const handleAddPage = () => {
    if (!quizTitle.trim()) {
      toast({
        title: "Error",
        description: "Please enter a quiz title first",
        variant: "destructive",
      });
      setIsQuizTitleEditing(true);
      return;
    }

    if (!currentQuizId) {
      // Save the quiz first if it's new
      saveMutation.mutate(
        { content: '', title: quizTitle },
        {
          onSuccess: (data) => {
            const newQuizId = data.quiz.id;
            setCurrentQuizId(newQuizId);
            setLocation(`/quiz/${newQuizId}`);
            // After redirect, create the page
            setTimeout(() => {
              setPageTitle('');
              setPageDialogOpen(true);
            }, 100);
          }
        }
      );
    } else {
      setPageTitle('');
      setPageDialogOpen(true);
    }
  };

  const handleAddSection = () => {
    if (!currentPage) {
      toast({
        title: "Error",
        description: "Please select a page first",
        variant: "destructive",
      });
      return;
    }
    setSectionTitle('');
    setSectionDialogOpen(true);
  };

  // Content Management
  const renderPageContent = () => {
    if (!currentQuizId) {
      return (
        <div className="text-center py-8">
          <h3 className="text-lg font-semibold mb-4">Create Your Quiz</h3>
          <p className="text-gray-600 mb-4">Start by adding a title to your quiz</p>
        </div>
      );
    }

    if (!quizData?.quiz?.pages || quizData.quiz.pages.length === 0) {
      return (
        <div className="text-center py-8">
          <h3 className="text-lg font-semibold mb-4">No Pages Yet</h3>
          <p className="text-gray-600 mb-4">Start by creating your first page</p>
          <Button onClick={handleAddPage} className="flex items-center gap-2">
            <Plus className="w-4 h-4" />
            Add First Page
          </Button>
        </div>
      );
    }

    return (
      <div className="grid gap-4">
        {quizData.quiz.pages.map((page: Page) => (
          <Card key={page.id} className={`${currentPage?.id === page.id ? 'border-primary' : ''}`}>
            <CardContent className="pt-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold">{page.title}</h3>
                <div className="flex gap-2">
                  <Button
                    variant={currentPage?.id === page.id ? "default" : "outline"}
                    onClick={() => {
                      setCurrentPage(page);
                      setCurrentSection(null);
                      setContent('');
                    }}
                  >
                    {currentPage?.id === page.id ? 'Selected' : 'Select Page'}
                  </Button>
                  {currentPage?.id === page.id && (
                    <Button
                      variant="outline"
                      onClick={handleAddSection}
                      className="flex items-center gap-2"
                    >
                      <Plus className="w-4 h-4" />
                      Add Section
                    </Button>
                  )}
                </div>
              </div>

              {page.sections && page.sections.length > 0 ? (
                <DragDropContext onDragEnd={handleDragEnd}>
                  <Droppable droppableId={`page-${page.id}-sections`}>
                    {(provided) => (
                      <div
                        {...provided.droppableProps}
                        ref={provided.innerRef}
                        className="grid grid-cols-1 gap-2 mt-4"
                      >
                        {page.sections.map((section, index) => (
                          <Draggable
                            key={section.id}
                            draggableId={`section-${section.id}`}
                            index={index}
                          >
                            {(provided, snapshot) => (
                              <div
                                ref={provided.innerRef}
                                {...provided.draggableProps}
                                className={`transition-shadow ${
                                  snapshot.isDragging ? 'shadow-lg' : ''
                                }`}
                              >
                                <Button
                                  variant={currentSection?.id === section.id ? "default" : "outline"}
                                  onClick={() => {
                                    setCurrentSection(section);
                                    setContent(section.content || '');
                                    if (editorRef.current) {
                                      editorRef.current.setContent(section.content || '');
                                    }
                                  }}
                                  className="justify-between w-full group"
                                >
                                  <div className="flex items-center gap-2 flex-1">
                                    <div
                                      {...provided.dragHandleProps}
                                      className="cursor-grab active:cursor-grabbing p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-800"
                                    >
                                      <GripVertical className="w-4 h-4 opacity-50 group-hover:opacity-100" />
                                    </div>
                                    <span>{section.title}</span>
                                  </div>
                                  <Button
                                    variant="destructive"
                                    size="sm"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (confirm('Are you sure you want to delete this section?')) {
                                        deleteMutation.mutate(section.id);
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
                                  </Button>
                                </Button>
                              </div>
                            )}
                          </Draggable>
                        ))}
                        {provided.placeholder}
                      </div>
                    )}
                  </Droppable>
                </DragDropContext>
              ) : currentPage?.id === page.id ? (
                <p className="text-sm text-gray-500">No sections yet. Add a section to begin.</p>
              ) : null}
            </CardContent>
          </Card>
        ))}
      </div>
    );
  };

  const handleSaveQuiz = () => {
    if (!isEditorReady || !currentSection) {
      toast({
        title: "Error",
        description: "Please select a section to save",
        variant: "destructive",
      });
      return;
    }

    const content = editorRef.current.getContent();
    saveMutation.mutate({ content, title: currentSection.title });
  };

  const validateClozeAnswers = () => {
    const inputs = document.querySelectorAll<HTMLInputElement>('input[data-correct-answer]');
    inputs.forEach((input) => {
      const userAnswer = input.value.trim();
      const correctAnswer = input.getAttribute('data-correct-answer');

      if (userAnswer === correctAnswer) {
        input.classList.add('border-green-500'); // Correct answer
        input.classList.remove('border-red-500');
      } else {
        input.classList.add('border-red-500'); // Incorrect answer
        input.classList.remove('border-green-500');
      }
    });
  };

  const handleSavePage = () => {
    if (!pageTitle.trim()) {
      toast({
        title: "Error",
        description: "Please enter a title for the page",
        variant: "destructive",
      });
      return;
    }
    pageCreateMutation.mutate(pageTitle, {
      onSuccess: (data) => {
        queryClient.invalidateQueries({ queryKey: [`/api/quizzes/${currentQuizId}`] });
        setCurrentPage(data.page);
        setPageDialogOpen(false);
        toast({
          title: "Success",
          description: "Page created successfully",
        });
      }
    });
  };

  const handleSaveSection = () => {
    if (!sectionTitle.trim()) {
      toast({
        title: "Error",
        description: "Please enter a title for the section",
        variant: "destructive",
      });
      return;
    }
    sectionCreateMutation.mutate(sectionTitle, {
      onSuccess: (data) => {
        if (editorRef.current) {
          editorRef.current.setContent('');
        }
        setContent('');
        queryClient.invalidateQueries({ queryKey: [`/api/quizzes/${currentQuizId}`] });
        setCurrentSection(data.section);
        setSectionDialogOpen(false);
        toast({
          title: "Success",
          description: "Section created successfully",
        });
      }
    });
  };

  const navigateSection = (direction: 'prev' | 'next') => {
    if (!currentPage || !currentSection) return;

    // Always store current answers regardless of submission state
    const selects = document.querySelectorAll<HTMLSelectElement>('select[data-correct-answer]');
    const inputs = document.querySelectorAll<HTMLInputElement>('input[data-correct-answer]');
    const inputslist = document.querySelectorAll<HTMLInputElement>('input[data-correct-answers]');

    // Map dropdowns to currentAnswers
    const dropdownAnswers = Array.from(selects).map((select, index) => {
      const elementId = `quiz-select-${index}`;
      const correctAnswer = select.getAttribute('data-correct-answer');
      const selectedValue = (select as HTMLSelectElement).value;
      return {
        value: selectedValue,
        isCorrect: selectedValue === correctAnswer,
        correctAnswer: correctAnswer || '',
        elementId,
      };
    });

    // Map inputs to inputAnswers
    const inputAnswers = Array.from(inputs).map((input, index) => {
      const elementId = `quiz-input-${index}`;
      const correctAnswer = input.getAttribute('data-correct-answer');
      const userAnswer = (input as HTMLInputElement).value.trim();
      return {
        value: userAnswer,
        isCorrect: userAnswer === correctAnswer,
        correctAnswer: correctAnswer || '',
        elementId,
      };
    });

    // Map inputs to inputAnswers
    const inputlistAnswers = Array.from(inputslist).map((input, index) => {
      const elementId = `quiz-list-${index}`;
      //const correctAnswers = element.dataset.correctAnswers.split(',');
      const correctAnswers = input.getAttribute('data-correct-answers').split(',');
      const userAnswer = (input as HTMLInputElement).value.trim();
      return {
        value: userAnswer,
        isCorrect: correctAnswers.includes(userAnswer),
        correctAnswer: input.getAttribute('data-correct-answers') || '',
        elementId,
      };
    });
    // Combine both arrays
    const currentAnswers = [...dropdownAnswers, ...inputAnswers, ...inputlistAnswers];

    setSectionAnswers(prev => ({
      ...prev,
      [currentSection.id]: currentAnswers
    }));

    const sections = currentPage.sections;
    const currentIndex = sections.findIndex(s => s.id === currentSection.id);

    if (direction === 'next' && currentIndex < sections.length - 1) {
      const nextSection = sections[currentIndex + 1];
      setCurrentSection(nextSection);
      setContent(nextSection.content);
      setSubmittedAnswers(sectionAnswers[nextSection.id] || []);
    } else if (direction === 'prev' && currentIndex > 0) {
      const prevSection = sections[currentIndex - 1];
      setCurrentSection(prevSection);
      setContent(prevSection.content);
      setSubmittedAnswers(sectionAnswers[prevSection.id] || []);
    }
  };

  const [isPreviewDialogOpen, setPreviewDialogOpen] = useState(false);

  const handlePreviewToggle = async () => {
    if (!isPreviewDialogOpen) {
      if (currentSection && editorRef.current?.isDirty()) {
        const content = editorRef.current.getContent();
        await saveMutation.mutateAsync({ content, title: currentSection.title });
      }

      if (currentQuizId) {
        await queryClient.invalidateQueries({ queryKey: [`/api/quizzes/${currentQuizId}`] });
      }

      setQuizScore(null);
      setSubmittedAnswers([]);
      setSectionAnswers({});
    }
    setPreviewDialogOpen(!isPreviewDialogOpen);
  };

  const handleSubmitQuiz = () => {
    if (!currentQuizId || !currentPage || !currentSection) {
      toast({
        title: "Error",
        description: "Please save the quiz first",
        variant: "destructive",
      });
      return;
    }

    const previewContainer = document.querySelector('.preview-container');
    if (!previewContainer) return;

    const selects = previewContainer.querySelectorAll<HTMLSelectElement>('select[data-correct-answer]');
    let score = 0;
    const total = selects.length;
    const answers: { value: string; isCorrect: boolean; correctAnswer: string; elementId: string }[] = [];
    const pageScores: Record<number, number> = {};
    const sectionScores: Record<number, number> = {};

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
        elementId,
      });

      if (isCorrect) {
        score++;
        pageScores[currentPage.id] = (pageScores[currentPage.id] || 0) + 1;
        sectionScores[currentSection.id] = (sectionScores[currentSection.id] || 0) + 1;
      }


    });

    const inputs = previewContainer.querySelectorAll<HTMLInputElement>('input[data-correct-answer]');
    let input_score = 0;
    const input_total = inputs.length;

    //const pageScores: Record<number, number> = {};
    //const sectionScores: Record<number, number> = {};

    inputs.forEach((input, index) => {
      const elementId = `quiz-input-${index}`;
      input.setAttribute('id', elementId);

      const correctAnswer = (input as HTMLInputElement).getAttribute('data-correct-answer');
      const selectedValue = (input as HTMLInputElement).value;
      const isCorrect = selectedValue === correctAnswer;

      answers.push({
        value: selectedValue,
        isCorrect,
        correctAnswer: correctAnswer || '',
        elementId,
      });

    });

    const inputslist = previewContainer.querySelectorAll<HTMLInputElement>('input[data-correct-answers]');
    let input_list_score = 0;
    const input_list_total = inputslist.length;

    //const pageScores: Record<number, number> = {};
    //const sectionScores: Record<number, number> = {};

    inputslist.forEach((input, index) => {
      const elementId = `quiz-list-${index}`;
      input.setAttribute('id', elementId);

      const correctAnswers = (input as HTMLInputElement).getAttribute('data-correct-answers').split(",");
      const selectedValue = (input as HTMLInputElement).value;
      const isCorrect = correctAnswers.includes(selectedValue);

      answers.push({
        value: selectedValue,
        isCorrect,
        correctAnswer: (input as HTMLInputElement).getAttribute('data-correct-answers') || '',
        elementId,
      });

    });

    setSubmittedAnswers(answers);
    // Store answers for the current section
    setSectionAnswers(prev => ({
      ...prev,
      [currentSection.id]: answers
    }));
    setQuizScore({ score, total, pageScores, sectionScores });
  };

  const [submittedAnswers, setSubmittedAnswers] = useState<{
    value: string;
    isCorrect: boolean;
    correctAnswer: string;
    elementId: string;
  }[]>([]);


  if (isLoadingQuiz) {
    return (
      <div className="container mx-auto p-4 max-w-5xl flex items-center justify-center min-h-[500px]">
        <Loader2 className="w-8 h-8 animate-spin text-gray-500" />
      </div>
    );
  }

  const transformContent = (htmlContent: string) => {
    let inputIndex = 0;
    let transformedContent = htmlContent.replace(
      /<cloze>(.*?)<\/cloze>/g,
      (_match, text) => {
        const elementId = `quiz-input-${inputIndex}`;

        inputIndex++;
        // Check both submitted answers and stored section answers
        const submittedAnswer = submittedAnswers.find(a => a.elementId === elementId) ||
          (currentSection && sectionAnswers[currentSection.id]?.find(a => a.elementId === elementId));

        let selectClass = 'border-2 rounded px-2 py-1 mx-1 transition-all duration-200 inline-block';
        selectClass += submittedAnswer?.value ? ' w-fit' : ' min-w-[160px] max-w-[200px]';


        let feedbackMessage = '';
        let feedbackClass = 'ml-2 text-sm inline-block';
        let maxlength = text.length;
        if (submittedAnswer && quizScore) {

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

        return `
          <input
            id="${elementId}"
            class="${selectClass}"
            type="text"
            size="${maxlength}"
            ${quizScore && submittedAnswer ? `value="${submittedAnswer.value}"` : 'placeholder="Enter your answer"'}
            class="border border-gray-300 rounded px-2 py-1 mx-1"

            data-correct-answer="${text}"
            ${quizScore && submittedAnswer ? 'disabled' : ''}
          />
          ${submittedAnswer ? `<span class="${feedbackClass}">${feedbackMessage}</span>` : ''}

          `;

      }
    );

    let listIndex = 0;
    transformedContent = transformedContent.replace(
      /<cloze alternatives="(.*?)"?\s*>(.*?)<\/cloze>/g,
      (match, itemsStr, label) => {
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

          const elementId = `quiz-list-${listIndex}`;

          // Check both submitted answers and stored section answers
          const submittedAnswer = submittedAnswers.find(a => a.elementId === elementId) ||
            (currentSection && sectionAnswers[currentSection.id]?.find(a => a.elementId === elementId));

          let selectClass = 'border-2 rounded px-2 py-1 mx-1 transition-all duration-200 inline-block';
          selectClass += submittedAnswer?.value ? ' w-fit' : ' min-w-[160px] max-w-[200px]';


          let feedbackMessage = '';
          let feedbackClass = 'ml-2 text-sm inline-block';
          let maxLength = allOptions.reduce((max, str) => Math.max(max, str.length), 0);

          if (submittedAnswer && quizScore) {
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

          listIndex++;

          return `

          <input
            id="${elementId}"
            class="${selectClass}"
            type="text"
            size="${maxLength}"
            ${quizScore && submittedAnswer ? `value="${submittedAnswer.value}"` : 'placeholder="Enter your answer"'}
            class="border border-gray-300 rounded px-2 py-1 mx-1"
          
            data-correct-answers="${allOptions.join(',')}"
            ${quizScore && submittedAnswer ? 'disabled' : ''}
          />
          ${submittedAnswer ? `<span class="${feedbackClass}">${feedbackMessage}</span>` : ''}
          `;
        } catch (error) {
          console.error('Error parsing dropdown items:', error);
          return match;
        }
      }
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

          // Only randomize if we haven't submitted answers for this section
          if (randomize && submittedAnswers.length === 0) {
            for (let i = allOptions.length - 1; i > 0; i--) {
              const j = Math.floor(Math.random() * (i + 1));
              [allOptions[i], allOptions[j]] = [allOptions[j], allOptions[i]];
            }
          }

          const elementId = `quiz-select-${dropdownIndex}`;
          // Check both submitted answers and stored section answers
          const submittedAnswer = submittedAnswers.find(a => a.elementId === elementId) ||
            (currentSection && sectionAnswers[currentSection.id]?.find(a => a.elementId === elementId));

          let selectClass = 'border-2 rounded px-2 py-1 mx-1 transition-all duration-200 inline-block';
          selectClass += submittedAnswer?.value ? ' w-fit' : ' min-w-[160px] max-w-[200px]';

          let feedbackMessage = '';
          let feedbackClass = 'ml-2 text-sm inline-block';

          if (submittedAnswer && quizScore) {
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
          longestOption = allOptions.reduce((max, str) => Math.max(max, str.length), 0);

          const options = allOptions.map((item: string) =>
            `<option value="${item}" ${submittedAnswer?.value === item ? 'selected' : ''}>${item}</option>`
          ).join('');

          dropdownIndex++;

          return `
          <span ref={spanRef} className="invisible absolute">"${longestOption}"</span>
            <select
              id="${elementId}"
              data-correct-answer="${label}"
              class="${selectClass}"
              
              ${quizScore && submittedAnswer ? 'disabled' : ''}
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


      Example format:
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

  const generateMCQQuizContent = async () => {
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
      const prompt = `Create an educational mcq quiz about "${quizSubject}". The quiz should generate 5 questions to be completed by the student. For each question:
      1. Provide 4 plausible but incorrect alternatives
      2. Format the output in HTML with <dropdown> tags
      3. Place the correct answer inside the <dropdown> tag
      4. Place the incorrect alternatives in the items attribute as a JSON array
      5. Add randomize="1" attribute to randomize options


      Example format:
      <p>The capital of France is <dropdown items="[&quot;London&quot;,&quot;Berlin&quot;,&quot;Madrid&quot;]" randomize="1">Paris</dropdown>.</p>`;

      const response = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [{ role: "user", content: prompt }],
      });

      const generatedContent = response.choices[0].message.content;
      if (generatedContent && editorRef.current) {
        editorRef.current.setContent(generatedContent);
        setContent(generatedContent);
        setGenerateMCQDialogOpen(false);
        toast({
          title: "Success",
          description: "MCQ Quiz content generated successfully",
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
  const handleDragEnd = (result: any) => {
    if (!result.destination || !currentPage) return;

    const sourceIndex = result.source.index;
    const destinationIndex = result.destination.index;

    if (sourceIndex === destinationIndex) return;

    const sectionId = currentPage.sections[sourceIndex].id;
    reorderMutation.mutate({ sectionId, newIndex: destinationIndex });
  };

  return (
    <div className="container mx-auto p-4 max-w-5xl">
      <Card className="p-6">
        <div className="flex justify-between items-center mb-6">
          {isQuizTitleEditing ? (
            <div className="flex gap-2 items-center flex-1 mr-4">
              <Input
                value={quizTitleInput}
                onChange={(e) => setQuizTitleInput(e.target.value)}
                placeholder="Enter quiz title..."
                className="text-2xl font-bold"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handleSaveQuizTitle();
                  } else if (e.key === 'Escape') {
                    setIsQuizTitleEditing(false);
                    setQuizTitleInput(quizTitle);
                  }
                }}
              />
              <Button
                onClick={handleSaveQuizTitle}
                variant="outline"
                size="sm"
              >
                Save
              </Button>
              <Button
                onClick={() => {
                  setIsQuizTitleEditing(false);
                  setQuizTitleInput(quizTitle);
                }}
                variant="outline"
                size="sm"
              >
                Cancel
              </Button>
            </div>
          ) : (
            <h1
              className="text-2xl font-bold cursor-pointer hover:bg-gray-100 px-2 py-1 rounded"
              onClick={() => setIsQuizTitleEditing(true)}
            >
              {quizTitle || 'Click to add quiz title'}
            </h1>
          )}
          <Button
            onClick={handleAddPage}
            className="flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Add Page
          </Button>
        </div>

        {/* Pages and Sections Hierarchy */}
        <div className="mb-8">
          {renderPageContent()}
        </div>

        {/* Editor/Preview Area */}
        {currentSection && (
          <Card className="mt-6">
            <CardContent className="pt-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-semibold">{currentSection.title}</h2>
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
                    Generate Cloze
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => setGenerateMCQDialogOpen(true)}
                    className="flex items-center gap-2"
                    disabled={!isEditorReady || isGenerating}
                  >
                    {isGenerating ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Wand2 className="w-4 h-4" />
                    )}
                    Generate MCQ
                  </Button>
                  <Button
                    onClick={handlePreviewToggle}
                    variant="outline"
                    className="flex items-center gap-2"
                  >
                    <Eye className="w-4 h-4" />
                    Preview
                  </Button>
                  <Button
                    onClick={handleSaveQuiz}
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

              <Dialog open={isPreviewDialogOpen} onOpenChange={setPreviewDialogOpen}>
                <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle>Preview Quiz</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between mb-4">
                      <Button
                        variant="outline"
                        onClick={() => navigateSection('prev')}
                        disabled={!currentPage?.sections || currentPage.sections.indexOf(currentSection) <= 0}
                      >
                        <ChevronLeft className="w-4 h-4 mr-2" />
                        Previous Section
                      </Button>
                      {quizScore && (
                        <div className="text-center">
                          <div className="text-sm text-gray-600">
                            {currentSection && (
                              <>
                                Section Score: {quizScore.sectionScores[currentSection.id] || 0}
                                <br />
                              </>
                            )}
                            {currentPage && (
                              <>
                                Page Score: {quizScore.pageScores[currentPage.id] || 0}
                                <br />
                              </>
                            )}
                            Total Score: {quizScore.score}/{quizScore.total}
                          </div>
                        </div>
                      )}
                      <Button
                        variant="outline"
                        onClick={() => navigateSection('next')}
                        disabled={!currentPage?.sections || currentPage.sections.indexOf(currentSection) >= currentPage.sections.length - 1}
                      >
                        Next Section
                        <ChevronRight className="w-4 h-4 ml-2" />
                      </Button>
                    </div>
                    <div
                      className="preview-container prose max-w-none"
                      dangerouslySetInnerHTML={{ __html: transformContent(currentSection?.content || '') }}
                    />
                    {!quizScore && currentPage && currentSection &&
                      currentPage.sections.indexOf(currentSection) === currentPage.sections.length - 1 && (
                        <div className="flex justify-end mt4">
                          <Button
                            onClick={handleSubmitQuiz}
                            className="flex items-center gap-2"
                          >
                            <CheckCircle className="w-4 h-4" />
                            Submit Answers
                          </Button>
                        </div>
                      )}
                  </div>
                </DialogContent>
              </Dialog>

              {/* Editor */}
              {!isPreviewDialogOpen && (
                <TinyMCEEditor
                  onInit={(evt, editor) => {
                    editorRef.current = editor;
                    setIsEditorReady(true);
                  }}
                  value={content}
                  onEditorChange={(newContent) => {
                    setContent(newContent);
                  }}
                  init={{
                    base_url: '/tinymce',
                    height: 500,
                    plugins: "link lists image media table makegap makedropdown code fullscreen searchreplace accordion pagebreak codesample importcss",
                    toolbar1: "undo redo | bold italic underline forecolor | fontsize | bullist numlist | link image media | table",
                    toolbar2: "makegap fullscreen code searchreplace accordion pagebreak codesample makedropdown",
                    content_css: "/tinymce/css/tinymce.css",
                    extended_valid_elements: "cloze[alternatives],dropdown[items|randomize],worddrop[list]",
                    menubar: true,
                    content_style: 'body { font-family:Helvetica,Arial,sans-serif; font-size:14px }',
                    skin: "oxide",
                    promotion: false,
                  }}
                />
              )}
            </CardContent>
          </Card>
        )}

        {/* Add Page Dialog */}
        <Dialog open={isPageDialogOpen} onOpenChange={setPageDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add New Page</DialogTitle>
              <DialogDescription>
                Enter a title for the new page.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="page-title" className="text-right">
                  Title
                </Label>
                <Input
                  id="page-title"
                  value={pageTitle}
                  onChange={(e) => setPageTitle(e.target.value)}
                  className="col-span-3"
                  placeholder="Enter page title..."
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setPageDialogOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleSavePage} disabled={pageCreateMutation.isPending}>
                {pageCreateMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                ) : null}
                Add Page
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        {/* Generate Dialog Cloze */}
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
        {/* Generate Dialog MCQ */}
        <Dialog open={isGenerateMCQDialogOpen} onOpenChange={setGenerateMCQDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Generate MCQ Quiz Content</DialogTitle>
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
              <Button variant="outline" onClick={() => setGenerateMCQDialogOpen(false)}>
                Cancel
              </Button>
              <Button onClick={generateMCQQuizContent} disabled={isGenerating}>
                {isGenerating ? (
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                ) : null}
                Generate Content
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Add Section Dialog */}
        <Dialog open={isSectionDialogOpen} onOpenChange={setSectionDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add New Section</DialogTitle>
              <DialogDescription>
                Enter a title for the new section.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="section-title" className="text-right">
                  Title
                </Label>
                <Input
                  id="section-title"
                  value={sectionTitle}
                  onChange={(e) => setSectionTitle(e.target.value)}
                  className="col-span-3"
                  placeholder="Enter section title..."
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setSectionDialogOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleSaveSection} disabled={sectionCreateMutation.isPending}>
                {sectionCreateMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                ) : null}
                Add Section
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </Card>
    </div>
  );
}