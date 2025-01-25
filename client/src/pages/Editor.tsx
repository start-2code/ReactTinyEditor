import { useState, useRef, useEffect } from 'react';
import { Editor as TinyMCEEditor } from '@tinymce/tinymce-react';
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Eye, Save, Edit2, CheckCircle, Loader2, Plus, ChevronLeft, ChevronRight } from 'lucide-react';
import { useToast } from "@/hooks/use-toast";
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import type { SelectQuiz } from "@db/schema";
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
    enabled: !!id,
  });

  useEffect(() => {
    if (quizData?.quiz) {
      setQuizTitle(quizData.quiz.title || '');
      setCurrentQuizId(quizData.quiz.id);

      // Set the first page and section as current if available
      if (quizData.quiz.pages?.length > 0) {
        const firstPage = quizData.quiz.pages[0];
        setCurrentPage(firstPage);
        if (firstPage.sections?.length > 0) {
          setCurrentSection(firstPage.sections[0]);
        }
      }
    }
  }, [quizData]);

  // Update editor content when section changes
  useEffect(() => {
    if (isEditorReady && editorRef.current && !isPreview && currentSection) {
      editorRef.current.setContent(currentSection.content);
    }
  }, [isEditorReady, currentSection, isPreview]);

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
        setCurrentQuizId(data.quiz.id);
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

  const pageCreateMutation = useMutation({
    mutationFn: async (title: string) => {
      if (!currentQuizId) throw new Error('No quiz selected');

      const response = await fetch('/api/pages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, quizId: currentQuizId }),
        credentials: 'include',
      });

      if (!response.ok) throw new Error(await response.text());
      return response.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: [`/api/quizzes/${currentQuizId}`] });
      setCurrentPage(data.page);
      setPageDialogOpen(false);
      toast({
        title: "Success",
        description: "Page created successfully",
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

  const handleAddPage = () => {
    if (!currentQuizId) {
      // Save the quiz first if it's new
      saveMutation.mutate({ content: '', title: quizTitle || 'Untitled Quiz' });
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

  const handleSavePage = () => {
    if (!pageTitle.trim()) {
      toast({
        title: "Error",
        description: "Please enter a title for the page",
        variant: "destructive",
      });
      return;
    }
    pageCreateMutation.mutate(pageTitle);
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
    sectionCreateMutation.mutate(sectionTitle);
  };

  const navigateSection = (direction: 'prev' | 'next') => {
    if (!currentPage || !currentSection) return;

    const sections = currentPage.sections;
    const currentIndex = sections.findIndex(s => s.id === currentSection.id);

    if (direction === 'next' && currentIndex < sections.length - 1) {
      setCurrentSection(sections[currentIndex + 1]);
    } else if (direction === 'prev' && currentIndex > 0) {
      setCurrentSection(sections[currentIndex - 1]);
    }
  };

  const handlePreviewToggle = () => {
    setIsPreview(!isPreview);
    setQuizScore(null);
    setSubmittedAnswers([]);
  };

  const handleSubmitQuiz = () => {
    if (!currentQuizId || !currentPage) {
      toast({
        title: "Error",
        description: "Please save the quiz first",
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
        if (currentSection) {
          sectionScores[currentSection.id] = (sectionScores[currentSection.id] || 0) + 1;
        }
      }
    });

    setSubmittedAnswers(answers);
    setQuizScore({ score, total, pageScores, sectionScores });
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
              onClick={handleAddPage}
              className="flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Add Page
            </Button>
            {currentPage && (
              <Button
                variant="outline"
                onClick={handleAddSection}
                className="flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                Add Section
              </Button>
            )}
            {currentSection && (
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
            )}
          </div>
        </div>

        {/* Page navigation */}
        {quizData?.quiz.pages && quizData.quiz.pages.length > 0 && (
          <div className="mb-4 flex gap-2 overflow-x-auto pb-2">
            {quizData.quiz.pages.map((page) => (
              <Button
                key={page.id}
                variant={currentPage?.id === page.id ? "default" : "outline"}
                onClick={() => setCurrentPage(page)}
              >
                {page.title}
              </Button>
            ))}
          </div>
        )}

        {/* Section navigation */}
        {currentPage?.sections && currentPage.sections.length > 0 && (
          <div className="mb-4 flex gap-2 overflow-x-auto pb-2">
            {currentPage.sections.map((section) => (
              <Button
                key={section.id}
                variant={currentSection?.id === section.id ? "default" : "outline"}
                onClick={() => setCurrentSection(section)}
              >
                {section.title}
              </Button>
            ))}
          </div>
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

        {/* Content Area */}
        {isPreview ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between mb-4">
              <Button
                variant="outline"
                onClick={() => navigateSection('prev')}
                disabled={!currentPage?.sections || currentPage.sections.indexOf(currentSection!) <= 0}
              >
                <ChevronLeft className="w-4 h-4 mr-2" />
                Previous Section
              </Button>
              <div className="text-center">
                <h2 className="text-lg font-semibold">{currentSection?.title}</h2>
                {quizScore && (
                  <div className="text-sm text-gray-600">
                    Section Score: {quizScore.sectionScores[currentSection?.id || 0] || 0}
                    <br />
                    Page Score: {quizScore.pageScores[currentPage?.id || 0] || 0}
                    <br />
                    Total Score: {quizScore.score}/{quizScore.total}
                  </div>
                )}
              </div>
              <Button
                variant="outline"
                onClick={() => navigateSection('next')}
                disabled={!currentPage?.sections || currentPage.sections.indexOf(currentSection!) >= currentPage.sections.length - 1}
              >
                Next Section
                <ChevronRight className="w-4 h-4 ml-2" />
              </Button>
            </div>
            <div
              className="preview-container prose max-w-none"
              dangerouslySetInnerHTML={{ __html: currentSection?.content || '' }}
            />
            <div className="flex justify-between items-center mt-4">
              <Button
                onClick={handlePreviewToggle}
                variant="outline"
                className="flex items-center gap-2"
              >
                <Edit2 className="w-4 h-4" />
                Edit
              </Button>
              <Button
                onClick={handleSubmitQuiz}
                className="flex items-center gap-2"
                disabled={submittedAnswers.length > 0}
              >
                <CheckCircle className="w-4 h-4" />
                Submit Answers
              </Button>
            </div>
          </div>
        ) : (
          <>
            {currentSection ? (
              <>
                <TinyMCEEditor
                  onInit={(evt, editor) => {
                    editorRef.current = editor;
                    setIsEditorReady(true);
                  }}
                  initialValue={currentSection.content}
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
                <div className="flex justify-end mt-4">
                  <Button
                    onClick={handlePreviewToggle}
                    variant="outline"
                    className="flex items-center gap-2"
                  >
                    <Eye className="w-4 h-4" />
                    Preview
                  </Button>
                </div>
              </>
            ) : (
              <div className="text-center py-8 text-gray-500">
                {currentPage ? 'Select or create a section to start editing' : 'Select or create a page to start editing'}
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}