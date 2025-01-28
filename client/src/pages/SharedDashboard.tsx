import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";

interface Quiz {
  id: number;
  title: string;
  createdAt: string;
  visibility: 'public' | 'private';
}

export function SharedDashboard() {
  const [, setLocation] = useLocation();

  const { data, isLoading, error } = useQuery<{ quizzes: Quiz[] }>({
    queryKey: ['/api/quizzes/shared'],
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
      <h1 className="text-2xl font-bold mb-6">Available Quizzes</h1>

      <div className="grid gap-4">
        {data?.quizzes.map((quiz) => (
          <Card key={quiz.id} className="p-4 hover:shadow-md transition-shadow">
            <CardContent className="p-0">
              <div className="flex justify-between items-center">
                <div>
                  <h2 className="text-lg font-semibold">{quiz.title}</h2>
                  <p className="text-sm text-gray-500">
                    Created {new Date(quiz.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <Button 
                  onClick={() => setLocation(`/quiz/${quiz.id}/share`)}
                  className="flex items-center gap-2"
                >
                  Take Quiz
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}

        {(!data?.quizzes || data.quizzes.length === 0) && (
          <Card className="p-6 text-center">
            <h2 className="text-lg font-semibold text-gray-700">No Quizzes Available</h2>
            <p className="text-gray-500">Check back later for new quizzes</p>
          </Card>
        )}
      </div>
    </div>
  );
}