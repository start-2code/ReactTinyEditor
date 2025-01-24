import type { Express } from "express";
import { createServer } from "http";
import { db } from "@db";
import { quizzes, quizAttempts } from "@db/schema";
import { eq } from "drizzle-orm";

export function registerRoutes(app: Express) {
  // Save quiz content
  app.post('/api/quizzes', async (req, res) => {
    try {
      const { content } = req.body;
      if (content === undefined) {
        return res.status(400).json({ message: 'Content field is required in the request body' });
      }

      // Create a new quiz entry
      const [quiz] = await db.insert(quizzes).values({
        userId: 1, // TODO: Replace with actual user ID from session
        title: 'Untitled Quiz', // TODO: Add title field to request
        content,
        visibility: 'private',
        slug: `quiz-${Date.now()}`, // TODO: Generate proper slug
      }).returning();

      res.json({ 
        message: 'Quiz saved successfully',
        quiz
      });
    } catch (error) {
      console.error('Error saving content:', error);
      res.status(500).json({ message: 'Failed to save content' });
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
        where: eq(quizzes.id, id),
      });

      if (!quiz) {
        return res.status(404).json({ message: 'Quiz not found' });
      }

      res.json({ quiz });
    } catch (error) {
      console.error('Error loading quiz:', error);
      res.status(500).json({ message: 'Failed to load quiz' });
    }
  });

  // Save quiz attempt
  app.post('/api/quiz-attempts', async (req, res) => {
    try {
      const { quizId, userId, score, maxScore, answers } = req.body;

      if (!quizId || !userId || score === undefined || !maxScore || !answers) {
        return res.status(400).json({ message: 'Missing required fields' });
      }

      const [attempt] = await db.insert(quizAttempts).values({
        quizId,
        userId,
        score,
        maxScore,
        answers: JSON.stringify(answers),
      }).returning();

      res.json({ 
        message: 'Quiz attempt saved successfully',
        attempt
      });
    } catch (error) {
      console.error('Error saving quiz attempt:', error);
      res.status(500).json({ message: 'Failed to save quiz attempt' });
    }
  });

  return createServer(app);
}