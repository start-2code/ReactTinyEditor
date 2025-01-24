import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Plus, FileEdit, Loader2 } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

interface Quiz {
  id: number;
  title: string;
  createdAt: string;
  updatedAt: string;
  visibility: 'public' | 'private';
}

export function QuizList() {
  const [, setLocation] = useLocation();
  const { data, isLoading, error } = useQuery<{ quizzes: Quiz[] }>({
    queryKey: ['/api/quizzes'],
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
        <Button onClick={() => setLocation("/")} className="flex items-center gap-2">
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
                <span className={`inline-block px-2 py-1 text-xs rounded-full mt-2 ${
                  quiz.visibility === 'public' 
                    ? 'bg-green-100 text-green-800' 
                    : 'bg-gray-100 text-gray-800'
                }`}>
                  {quiz.visibility}
                </span>
              </div>
              <Button 
                variant="outline"
                onClick={() => setLocation(`/quiz/${quiz.id}`)}
                className="flex items-center gap-2"
              >
                <FileEdit className="w-4 h-4" />
                Edit
              </Button>
            </div>
          </Card>
        ))}

        {data?.quizzes.length === 0 && (
          <Card className="p-6 text-center">
            <h2 className="text-lg font-semibold text-gray-700 mb-2">No Quizzes Yet</h2>
            <p className="text-gray-500 mb-4">Create your first quiz to get started</p>
            <Button onClick={() => setLocation("/")} className="flex items-center gap-2 mx-auto">
              <Plus className="w-4 h-4" />
              Create New Quiz
            </Button>
          </Card>
        )}
      </div>
    </div>
  );
}
