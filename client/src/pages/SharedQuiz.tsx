
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2 } from "lucide-react";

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

  const { data, isLoading, error } = useQuery<{ quiz: Quiz }>({
    queryKey: [`/api/quizzes/${id}/share`],
    enabled: !!id,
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
          
          {data?.quiz.pages.map((page) => (
            <div key={page.id} className="mb-8">
              <h2 className="text-xl font-semibold mb-4">{page.title}</h2>
              {page.sections.map((section) => (
                <div key={section.id} className="mb-4">
                  <h3 className="text-lg font-medium mb-2">{section.title}</h3>
                  <div 
                    className="prose max-w-none"
                    dangerouslySetInnerHTML={{ __html: section.content }} 
                  />
                </div>
              ))}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
