import type { Express } from "express";
import { createServer, type Server } from "http";
import { db } from "@db";
import { quizzes, quizAttempts, quizAnswers } from "@db/schema";
import { eq } from "drizzle-orm";

export function registerRoutes(app: Express): Server {
  // Save quiz content
  app.post('/api/quizzes', async (req, res) => {
    try {
      const { content, userId } = req.body;
      if (content === undefined) {
        return res.status(400).json({ message: 'Content is required' });
      }

      const [quiz] = await db.insert(quizzes).values({
        content,
        userId: userId || null,
      }).returning();

      res.json({ message: 'Quiz saved successfully', quiz });
    } catch (error) {
      console.error('Error saving quiz:', error);
      res.status(500).json({ message: 'Failed to save quiz' });
    }
  });

  // Save quiz attempt
  app.post('/api/quiz-attempts', async (req, res) => {
    try {
      const { quizId, userId, answers, score, maxScore } = req.body;

      const [attempt] = await db.insert(quizAttempts).values({
        quizId,
        userId,
        score,
        maxScore,
      }).returning();

      // Save individual answers
      if (answers && answers.length > 0) {
        await db.insert(quizAnswers).values(
          answers.map((answer: any, index: number) => ({
            attemptId: attempt.id,
            questionIndex: index,
            answer: answer.value,
            isCorrect: answer.isCorrect,
          }))
        );
      }

      res.json({ message: 'Quiz attempt saved successfully', attempt });
    } catch (error) {
      console.error('Error saving quiz attempt:', error);
      res.status(500).json({ message: 'Failed to save quiz attempt' });
    }
  });

  // Get quiz attempts for a user
  app.get('/api/quiz-attempts/:userId', async (req, res) => {
    try {
      const { userId } = req.params;
      const attempts = await db.query.quizAttempts.findMany({
        where: eq(quizAttempts.userId, parseInt(userId)),
        with: {
          quiz: true,
          answers: true,
        },
        orderBy: (attempts, { desc }) => [desc(attempts.completedAt)],
      });

      res.json(attempts);
    } catch (error) {
      console.error('Error fetching quiz attempts:', error);
      res.status(500).json({ message: 'Failed to fetch quiz attempts' });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}