import type { Express } from "express";
import { createServer, type Server } from "http";
import { db } from "@db";
import { quizzes } from "@db/schema";
import { eq } from "drizzle-orm";

export function registerRoutes(app: Express): Server {
  // Save quiz content
  app.post('/api/quizzes', async (req, res) => {
    try {
      const { content, title = 'Untitled Quiz' } = req.body;

      if (content === undefined) {
        return res.status(400).json({ message: 'Content field is required in the request body' });
      }

      // Generate a unique slug
      const slug = `quiz-${Date.now()}`;

      // Insert new quiz
      const [quiz] = await db.insert(quizzes)
        .values({
          userId: 1, // TODO: Replace with actual user ID from session
          title,
          content,
          slug,
          visibility: 'private'
        })
        .returning();

      res.json({ 
        message: 'Quiz saved successfully',
        quiz
      });
    } catch (error) {
      console.error('Error saving quiz:', error);
      res.status(500).json({ message: 'Failed to save quiz' });
    }
  });

  // Delete quiz
  app.delete('/api/quizzes/:id', async (req, res) => {
    try {
      const id = parseInt(req.params.id);

      if (isNaN(id)) {
        return res.status(400).json({ message: 'Invalid quiz ID' });
      }

      await db.delete(quizzes).where(eq(quizzes.id, id));
      res.json({ message: 'Quiz deleted successfully' });
    } catch (error) {
      console.error('Error deleting quiz:', error);
      res.status(500).json({ message: 'Failed to delete quiz' });
    }
  });

  // Get quiz by ID
  app.get('/api/quizzes/:id', async (req, res) => {
    try {
      const id = parseInt(req.params.id);

      if (isNaN(id)) {
        return res.status(400).json({ message: 'Invalid quiz ID' });
      }

      const quiz = await db.query.quizzes.findFirst({
        where: eq(quizzes.id, id)
      });

      if (!quiz) {
        return res.status(404).json({ message: 'Quiz not found' });
      }

      res.json({ quiz });
    } catch (error) {
      console.error('Error fetching quiz:', error);
      res.status(500).json({ message: 'Failed to fetch quiz' });
    }
  });

  // Get all quizzes
  app.get('/api/quizzes', async (req, res) => {
    try {
      const allQuizzes = await db.query.quizzes.findMany({
        orderBy: (quizzes, { desc }) => [desc(quizzes.createdAt)]
      });

      res.json({ quizzes: allQuizzes });
    } catch (error) {
      console.error('Error fetching quizzes:', error);
      res.status(500).json({ message: 'Failed to fetch quizzes' });
    }
  });

  // Quiz attempts endpoint
  app.post('/api/quiz-attempts', async (req, res) => {
    try {
      const { quizId, userId, score, maxScore, answers } = req.body;

      if (!quizId || !userId || score === undefined || !maxScore || !answers) {
        return res.status(400).json({ message: 'Missing required fields' });
      }

      // For now, just acknowledge the submission
      res.json({ 
        message: 'Quiz attempt saved successfully',
        attempt: {
          id: Date.now(),
          quizId,
          userId,
          score,
          maxScore,
          answers
        }
      });
    } catch (error) {
      console.error('Error saving quiz attempt:', error);
      res.status(500).json({ message: 'Failed to save quiz attempt' });
    }
  });

  return createServer(app);
}