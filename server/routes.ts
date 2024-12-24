import type { Express } from "express";

export function registerRoutes(app: Express): void {
  // Content saving endpoint
  app.post('/api/quizzes', async (req, res) => {
    try {
      const { content } = req.body;
      // Allow empty content but not undefined
      if (content === undefined) {
        return res.status(400).json({ message: 'Content field is required in the request body' });
      }

      // In a real app, you'd save this to a database
      // For now, we'll just return success
      res.json({ 
        message: 'Quiz saved successfully',
        quiz: {
          id: Date.now(), // Temporary ID for testing
          content 
        }
      });
    } catch (error) {
      console.error('Error saving content:', error);
      res.status(500).json({ message: 'Failed to save content' });
    }
  });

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
}