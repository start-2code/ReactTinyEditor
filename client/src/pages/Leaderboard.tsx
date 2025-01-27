import { useState, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Trophy, Medal, Clock, User, Loader2 } from "lucide-react";
import type { SelectQuiz, SelectQuizAttempt } from "@db/schema";
import { useQuery } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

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
  const [isConnecting, setIsConnecting] = useState(false);
  const { toast } = useToast();

  // Fetch initial leaderboard data
  const { data: initialData, isLoading, error } = useQuery<{ attempts: LeaderboardEntry[] }>({
    queryKey: ['/api/leaderboard'],
  });

  useEffect(() => {
    if (initialData?.attempts) {
      setLeaderboardData(initialData.attempts);
    }
  }, [initialData]);

  useEffect(() => {
    let reconnectTimeout: NodeJS.Timeout;
    let retryCount = 0;
    const MAX_RETRIES = 5;
    const RETRY_DELAY = 5000;

    const connectWebSocket = () => {
      if (retryCount >= MAX_RETRIES) {
        toast({
          title: "Connection Error",
          description: "Unable to connect to real-time updates. Please refresh the page.",
          variant: "destructive",
        });
        return;
      }

      try {
        setIsConnecting(true);
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/ws/leaderboard`;
        const websocket = new WebSocket(wsUrl);

        websocket.onopen = () => {
          retryCount = 0;
          setIsConnecting(false);
          toast({
            title: "Connected",
            description: "Real-time updates are now active",
          });
        };

        websocket.onmessage = (event) => {
          try {
            const newAttempt = JSON.parse(event.data);
            setLeaderboardData(prev => {
              const updated = [...prev, newAttempt]
                .sort((a, b) => {
                  const aPercent = (a.score / a.maxScore) * 100;
                  const bPercent = (b.score / b.maxScore) * 100;
                  return bPercent - aPercent;
                })
                .slice(0, 100);
              return updated;
            });
          } catch (error) {
            console.error('Error processing WebSocket message:', error);
          }
        };

        websocket.onerror = (error) => {
          console.error('WebSocket error:', error);
          setIsConnecting(false);
        };

        websocket.onclose = () => {
          setIsConnecting(false);
          retryCount++;
          if (retryCount < MAX_RETRIES) {
            reconnectTimeout = setTimeout(connectWebSocket, RETRY_DELAY);
          }
        };

        setWs(websocket);
      } catch (error) {
        console.error('Error creating WebSocket:', error);
        setIsConnecting(false);
        retryCount++;
        if (retryCount < MAX_RETRIES) {
          reconnectTimeout = setTimeout(connectWebSocket, RETRY_DELAY);
        }
      }
    };

    connectWebSocket();

    return () => {
      if (ws) {
        ws.close();
      }
      if (reconnectTimeout) {
        clearTimeout(reconnectTimeout);
      }
    };
  }, [toast]);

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
        <Card className="border-red-200 bg-red-50">
          <CardContent className="pt-6">
            <h2 className="text-lg font-semibold text-red-700">Error Loading Leaderboard</h2>
            <p className="text-red-600">{error.message}</p>
            <Button
              variant="outline"
              className="mt-4"
              onClick={() => window.location.reload()}
            >
              Retry
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 max-w-5xl">
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center justify-between mb-6">
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Trophy className="w-8 h-8 text-yellow-400" />
              Quiz Leaderboard
            </h1>
            {isConnecting && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" />
                Connecting...
              </div>
            )}
          </div>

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