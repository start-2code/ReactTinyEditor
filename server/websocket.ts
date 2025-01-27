import { WebSocket, WebSocketServer } from 'ws';
import type { Server } from 'http';
import { db } from '@db';
import { leaderboard } from '@db/schema';
import { eq } from 'drizzle-orm';

interface LeaderboardUpdate {
  type: 'leaderboard_update';
  quizId: number;
  displayName: string;
  score: number;
  maxScore: number;
  completionTime: number;
}

export function setupWebSocket(server: Server) {
  const wss = new WebSocketServer({ server });

  // Store active connections by quiz ID
  const quizConnections: Map<number, Set<WebSocket>> = new Map();

  wss.on('connection', (ws: WebSocket, req: any) => {
    // Extract quiz ID from URL
    const url = new URL(req.url, 'http://dummy');
    const quizId = parseInt(url.searchParams.get('quizId') || '0');

    if (!quizId) {
      ws.close();
      return;
    }

    // Add connection to quiz group
    if (!quizConnections.has(quizId)) {
      quizConnections.set(quizId, new Set());
    }
    quizConnections.get(quizId)?.add(ws);

    // Send existing leaderboard data
    db.query.leaderboard.findMany({
      where: eq(leaderboard.quizId, quizId),
      orderBy: (leaderboard, { desc }) => [
        desc(leaderboard.score),
        desc(leaderboard.completionTime)
      ],
      limit: 10
    }).then(entries => {
      ws.send(JSON.stringify({
        type: 'leaderboard_init',
        entries
      }));
    });

    ws.on('message', async (data: string) => {
      try {
        const message = JSON.parse(data) as LeaderboardUpdate;
        
        if (message.type === 'leaderboard_update') {
          // Store the score in the database
          await db.insert(leaderboard).values({
            quizId: message.quizId,
            displayName: message.displayName,
            score: message.score,
            maxScore: message.maxScore,
            completionTime: message.completionTime,
          });

          // Get updated leaderboard
          const entries = await db.query.leaderboard.findMany({
            where: eq(leaderboard.quizId, message.quizId),
            orderBy: (leaderboard, { desc }) => [
              desc(leaderboard.score),
              desc(leaderboard.completionTime)
            ],
            limit: 10
          });

          // Broadcast to all connections for this quiz
          const connections = quizConnections.get(message.quizId);
          if (connections) {
            const update = JSON.stringify({
              type: 'leaderboard_update',
              entries
            });
            connections.forEach(client => {
              if (client.readyState === WebSocket.OPEN) {
                client.send(update);
              }
            });
          }
        }
      } catch (error) {
        console.error('Error handling websocket message:', error);
      }
    });

    ws.on('close', () => {
      // Remove connection from quiz group
      quizConnections.get(quizId)?.delete(ws);
      if (quizConnections.get(quizId)?.size === 0) {
        quizConnections.delete(quizId);
      }
    });
  });

  return wss;
}
