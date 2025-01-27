import { useState, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Trophy, Medal, Clock, User } from "lucide-react";
import type { SelectQuiz, SelectQuizAttempt } from "@db/schema";
import { useQuery } from "@tanstack/react-query";

interface LeaderboardEntry {
  username: string;
  score: number;
  maxScore: number;
  completionTime: string;
  quizId: number;
}

export function Leaderboard() {
  const [ws, setWs] = useState<WebSocket | null>(null);
  const [leaderboardData, setLeaderboardData] = useState<LeaderboardEntry[]>([]);

  // Fetch initial leaderboard data
  const { data: initialData } = useQuery<{ attempts: LeaderboardEntry[] }>({
    queryKey: ['/api/leaderboard'],
  });

  useEffect(() => {
    if (initialData?.attempts) {
      setLeaderboardData(initialData.attempts);
    }
  }, [initialData]);

  useEffect(() => {
    // Create WebSocket connection
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/leaderboard`;
    const websocket = new WebSocket(wsUrl);

    websocket.onopen = () => {
      console.log('Connected to leaderboard WebSocket');
    };

    websocket.onmessage = (event) => {
      const newAttempt = JSON.parse(event.data);
      setLeaderboardData(prev => {
        // Add new attempt and sort by score
        const updated = [...prev, newAttempt].sort((a, b) => {
          // Sort by score percentage (score/maxScore) in descending order
          const aPercent = (a.score / a.maxScore) * 100;
          const bPercent = (b.score / b.maxScore) * 100;
          return bPercent - aPercent;
        });
        // Keep only top 100 entries
        return updated.slice(0, 100);
      });
    };

    websocket.onerror = (error) => {
      console.error('WebSocket error:', error);
    };

    setWs(websocket);

    return () => {
      websocket.close();
    };
  }, []);

  const getScoreColor = (score: number, maxScore: number) => {
    const percentage = (score / maxScore) * 100;
    if (percentage >= 90) return 'text-green-500';
    if (percentage >= 70) return 'text-yellow-500';
    return 'text-red-500';
  };

  const getMedalIcon = (index: number) => {
    switch (index) {
      case 0:
        return <Trophy className="w-6 h-6 text-yellow-400" />;
      case 1:
        return <Medal className="w-6 h-6 text-gray-400" />;
      case 2:
        return <Medal className="w-6 h-6 text-amber-600" />;
      default:
        return null;
    }
  };

  return (
    <div className="container mx-auto p-4 max-w-5xl">
      <Card>
        <CardContent className="pt-6">
          <h1 className="text-2xl font-bold mb-6 flex items-center gap-2">
            <Trophy className="w-8 h-8 text-yellow-400" />
            Quiz Leaderboard
          </h1>

          <div className="space-y-4">
            {leaderboardData.map((entry, index) => (
              <div
                key={`${entry.quizId}-${entry.username}-${entry.completionTime}`}
                className="flex items-center gap-4 p-4 bg-card rounded-lg border transition-colors hover:bg-accent/5"
              >
                <div className="flex-shrink-0 w-8 text-center">
                  {getMedalIcon(index) || <span className="text-lg font-semibold">{index + 1}</span>}
                </div>

                <div className="flex-grow">
                  <div className="flex items-center gap-2">
                    <User className="w-4 h-4 text-muted-foreground" />
                    <span className="font-medium">{entry.username}</span>
                  </div>
                  <div className="text-sm text-muted-foreground flex items-center gap-2 mt-1">
                    <Clock className="w-4 h-4" />
                    {entry.completionTime}
                  </div>
                </div>

                <div className={`text-right ${getScoreColor(entry.score, entry.maxScore)}`}>
                  <div className="font-bold text-lg">
                    {entry.score}/{entry.maxScore}
                  </div>
                  <div className="text-sm">
                    {Math.round((entry.score / entry.maxScore) * 100)}%
                  </div>
                </div>
              </div>
            ))}

            {leaderboardData.length === 0 && (
              <div className="text-center py-8 text-muted-foreground">
                <Trophy className="w-12 h-12 mx-auto mb-4 opacity-50" />
                <p>No quiz attempts yet. Be the first to complete a quiz!</p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
