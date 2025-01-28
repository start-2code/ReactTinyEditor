import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Plus, FileEdit, Loader2, Trash2, Share, Globe, Lock } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { useToast } from "@/hooks/use-toast";

interface Quiz {
  id: number;
  title: string;
  createdAt: string;
  updatedAt: string;
  visibility: 'public' | 'private';
}

export function QuizList() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery<{ quizzes: Quiz[] }>({
    queryKey: ['/api/quizzes'],
  });

  const handleOnClick = (quiz: Quiz) => {
    setLocation(`/quiz/${quiz.id}`);
  };

  const toggleVisibilityMutation = useMutation({
    mutationFn: async ({ id, visibility }: { id: number; visibility: 'public' | 'private' }) => {
      const response = await fetch(`/api/quizzes/${id}/visibility`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ visibility }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || 'Failed to update quiz visibility');
      }

      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/quizzes'] });
      toast({
        title: "Success",
        description: "Quiz visibility updated successfully",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update quiz visibility",
        variant: "destructive",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const response = await fetch(`/api/quizzes/${id}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || 'Failed to delete quiz');
      }

      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/quizzes'] });
      toast({
        title: "Success",
        description: "Quiz deleted successfully",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete quiz",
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

  return (
    <div className="container mx-auto p-4 max-w-5xl">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">My Quizzes</h1>
        <Button onClick={() => setLocation("/editor")} className="flex items-center gap-2">
          <Plus className="w-4 h-4" />
          Create New Quiz
        </Button>
      </div>

      <div className="grid gap-4">
        {data?.quizzes.map((quiz) => (
          <Card key={quiz.id} className="p-4 hover:shadow-md transition-shadow">
            <div className="flex justify-between items-center">
              <div>
                <h2 className="text-lg font-semibold">{quiz.title}</h2>
                <p className="text-sm text-gray-500">
                  Created {formatDistanceToNow(new Date(quiz.createdAt))} ago
                </p>
                <div className="flex gap-2 mt-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => toggleVisibilityMutation.mutate({
                      id: quiz.id,
                      visibility: quiz.visibility === 'public' ? 'private' : 'public'
                    })}
                    className="flex items-center gap-1"
                  >
                    {quiz.visibility === 'public' ? (
                      <>
                        <Globe className="w-3 h-3" />
                        Public
                      </>
                    ) : (
                      <>
                        <Lock className="w-3 h-3" />
                        Private
                      </>
                    )}
                  </Button>
                </div>
              </div>
              <div className="flex gap-2">
                <Button 
                  variant="outline"
                  onClick={() => handleOnClick(quiz)}
                  className="flex items-center gap-2"
                >
                  <FileEdit className="w-4 h-4" />
                  Edit
                </Button>
                <Button
                  variant={quiz.visibility === 'public' ? 'default' : 'outline'}
                  onClick={() => {
                    if (quiz.visibility === 'private') {
                      toast({
                        title: "Cannot share private quiz",
                        description: "Make the quiz public first to share it.",
                        variant: "destructive",
                      });
                      return;
                    }
                    const shareUrl = `${window.location.origin}/quiz/${quiz.id}/share`;
                    navigator.clipboard.writeText(shareUrl);
                    toast({
                      title: "Share link copied!",
                      description: "Send this link to share your quiz.",
                    });
                  }}
                  className="flex items-center gap-2"
                >
                  <Share className="w-4 h-4" />
                  Share
                </Button>
                <Button 
                  variant="destructive"
                  onClick={() => deleteMutation.mutate(quiz.id)}
                  disabled={deleteMutation.isPending}
                  className="flex items-center gap-2"
                >
                  {deleteMutation.isPending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                  Delete
                </Button>
              </div>
            </div>
          </Card>
        ))}

        {data?.quizzes.length === 0 && (
          <Card className="p-6 text-center">
            <h2 className="text-lg font-semibold text-gray-700 mb-2">No Quizzes Yet</h2>
            <p className="text-gray-500 mb-4">Create your first quiz to get started</p>
            <Button onClick={() => setLocation("/editor")} className="flex items-center gap-2 mx-auto">
              <Plus className="w-4 h-4" />
              Create New Quiz
            </Button>
          </Card>
        )}
      </div>
    </div>
  );
}