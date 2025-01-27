import { useEffect, useState } from 'react';
import { Card, CardContent } from "./ui/card";
import { Trophy, Clock, Medal } from 'lucide-react';

interface LeaderboardEntry {
  displayName: string;
  score: number;
  maxScore: number;
  completionTime: number;
  createdAt: string;
}

interface LeaderboardProps {
  quizId: number;
}

export function Leaderboard({ quizId }: LeaderboardProps) {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [ws, setWs] = useState<WebSocket | null>(null);

  useEffect(() => {
    // Create WebSocket connection
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}?quizId=${quizId}`;
    const socket = new WebSocket(wsUrl);

    socket.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.type === 'leaderboard_init' || data.type === 'leaderboard_update') {
        setEntries(data.entries);
      }
    };

    setWs(socket);

    return () => {
      socket.close();
    };
  }, [quizId]);

  const formatTime = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  const getMedalColor = (index: number) => {
    switch (index) {
      case 0: return 'text-yellow-500'; // Gold
      case 1: return 'text-gray-400';   // Silver
      case 2: return 'text-amber-600';  // Bronze
      default: return 'text-gray-300';
    }
  };

  return (
    <Card className="w-full max-w-md mx-auto">
      <CardContent className="pt-6">
        <div className="flex items-center gap-2 mb-4">
          <Trophy className="h-5 w-5 text-yellow-500" />
          <h2 className="text-lg font-semibold">Leaderboard</h2>
        </div>

        <div className="space-y-3">
          {entries.map((entry, index) => (
            <div
              key={`${entry.displayName}-${entry.createdAt}`}
              className="flex items-center justify-between p-2 rounded-lg bg-gray-50 hover:bg-gray-100 transition-colors"
            >
              <div className="flex items-center gap-3">
                <Medal className={`h-5 w-5 ${getMedalColor(index)}`} />
                <div>
                  <p className="font-medium">{entry.displayName}</p>
                  <p className="text-sm text-gray-500">
                    Score: {entry.score}/{entry.maxScore} ({Math.round((entry.score/entry.maxScore) * 100)}%)
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 text-sm text-gray-500">
                <Clock className="h-4 w-4" />
                {formatTime(entry.completionTime)}
              </div>
            </div>
          ))}

          {entries.length === 0 && (
            <p className="text-center text-gray-500 py-4">
              No scores yet. Be the first to complete this quiz!
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
