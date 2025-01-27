import type { Express } from "express";
import { createServer, type Server } from "http";
import { WebSocket, WebSocketServer } from "ws";
import { db } from "@db";
import { quizzes, pages, sections, quizAttempts } from "@db/schema";
import { eq, desc, asc } from "drizzle-orm";

export function registerRoutes(app: Express): Server {
  const httpServer = createServer(app);

  // Create WebSocket server
  const wss = new WebSocketServer({ 
    server: httpServer,
    path: '/ws/leaderboard',
    verifyClient: ({ req }) => {
      // Skip verification for vite HMR requests
      return !req.headers['sec-websocket-protocol']?.includes('vite-hmr');
    }
  });

  // Store connected clients
  const clients = new Set<WebSocket>();

  wss.on('connection', (ws) => {
    clients.add(ws);
    console.log('Client connected to leaderboard WebSocket');

    ws.on('close', () => {
      clients.delete(ws);
      console.log('Client disconnected from leaderboard WebSocket');
    });

    ws.on('error', (error) => {
      console.error('WebSocket error:', error);
    });
  });

  // Broadcast leaderboard update to all connected clients
  function broadcastLeaderboardUpdate(attempt: any) {
    const message = JSON.stringify(attempt);
    clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    });
  }

  // Get leaderboard data
  app.get('/api/leaderboard', async (req, res) => {
    try {
      const attempts = await db.query.quizAttempts.findMany({
        orderBy: (quizAttempts, { desc }) => [desc(quizAttempts.createdAt)],
        limit: 100,
        with: {
          user: {
            columns: {
              username: true
            }
          },
          quiz: {
            columns: {
              title: true
            }
          }
        }
      });

      const formattedAttempts = attempts.map(attempt => ({
        username: attempt.user.username,
        score: attempt.score,
        maxScore: attempt.maxScore,
        completionTime: attempt.createdAt.toLocaleString(),
        quizId: attempt.quizId
      }));

      res.json({ attempts: formattedAttempts });
    } catch (error) {
      console.error('Error fetching leaderboard:', error);
      res.status(500).json({ message: 'Failed to fetch leaderboard' });
    }
  });

  // Save quiz attempt with leaderboard update
  app.post('/api/quiz-attempts', async (req, res) => {
    try {
      const { quizId, userId, score, maxScore, pageScores, sectionScores, answers, username } = req.body;

      if (!quizId || !userId || score === undefined || !maxScore) {
        return res.status(400).json({ message: 'Missing required fields' });
      }

      const [attempt] = await db.insert(quizAttempts)
        .values({
          quizId,
          userId,
          score,
          maxScore,
          pageScores: JSON.stringify(pageScores),
          sectionScores: JSON.stringify(sectionScores),
          answers: JSON.stringify(answers),
        })
        .returning();

      // Broadcast the new attempt to all connected clients
      broadcastLeaderboardUpdate({
        username,
        score,
        maxScore,
        completionTime: new Date().toLocaleString(),
        quizId
      });

      res.json({
        message: 'Quiz attempt saved successfully',
        attempt
      });
    } catch (error) {
      console.error('Error saving quiz attempt:', error);
      res.status(500).json({ message: 'Failed to save quiz attempt' });
    }
  });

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

      // First delete all sections associated with this quiz's pages
      const quizPages = await db.query.pages.findMany({
        where: eq(pages.quizId, id)
      });

      for (const page of quizPages) {
        await db.delete(sections).where(eq(sections.pageId, page.id));
      }

      // Then delete all pages
      await db.delete(pages).where(eq(pages.quizId, id));

      // Finally delete the quiz
      await db.delete(quizzes).where(eq(quizzes.id, id));

      res.json({ message: 'Quiz deleted successfully' });
    } catch (error) {
      console.error('Error deleting quiz:', error);
      res.status(500).json({ message: 'Failed to delete quiz' });
    }
  });

  // Get quiz by ID with pages and sections
  app.get('/api/quizzes/:id', async (req, res) => {
    try {
      const id = parseInt(req.params.id);

      if (isNaN(id)) {
        return res.status(400).json({ message: 'Invalid quiz ID' });
      }

      const quiz = await db.query.quizzes.findFirst({
        where: eq(quizzes.id, id),
        with: {
          pages: {
            orderBy: (pages, { asc }) => [asc(pages.orderIndex)],
            with: {
              sections: {
                orderBy: (sections, { asc }) => [asc(sections.orderIndex)]
              }
            }
          }
        }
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

  // Create a new page
  app.post('/api/pages', async (req, res) => {
    try {
      const { title, quizId } = req.body;

      if (!title || !quizId) {
        return res.status(400).json({ message: 'Title and quizId are required' });
      }

      // Get the current highest orderIndex for this quiz's pages
      const existingPages = await db.query.pages.findMany({
        where: eq(pages.quizId, quizId),
        orderBy: (pages, { desc }) => [desc(pages.orderIndex)]
      });

      const orderIndex = existingPages.length > 0 ? existingPages[0].orderIndex + 1 : 0;

      const [page] = await db.insert(pages)
        .values({
          title,
          quizId,
          orderIndex
        })
        .returning();

      // After creating the page, fetch the entire updated quiz
      const updatedQuiz = await db.query.quizzes.findFirst({
        where: eq(quizzes.id, quizId),
        with: {
          pages: {
            orderBy: (pages, { asc }) => [asc(pages.orderIndex)],
            with: {
              sections: {
                orderBy: (sections, { asc }) => [asc(sections.orderIndex)]
              }
            }
          }
        }
      });

      if (!updatedQuiz) {
        throw new Error('Failed to fetch updated quiz data');
      }

      // Find the newly created page in the updated quiz data
      const newPage = updatedQuiz.pages.find(p => p.id === page.id);
      if (!newPage) {
        throw new Error('Failed to locate newly created page');
      }

      res.json({
        page: newPage,
        quiz: updatedQuiz
      });
    } catch (error) {
      console.error('Error creating page:', error);
      res.status(500).json({ message: 'Failed to create page' });
    }
  });

  // Create a new section
  app.post('/api/sections', async (req, res) => {
    try {
      const { title, pageId, content = '' } = req.body;

      if (!title || !pageId) {
        return res.status(400).json({ message: 'Title and pageId are required' });
      }

      // Get the current highest orderIndex for this page's sections
      const existingSections = await db.query.sections.findMany({
        where: eq(sections.pageId, pageId),
        orderBy: (sections, { desc }) => [desc(sections.orderIndex)]
      });

      const orderIndex = existingSections.length > 0 ? existingSections[0].orderIndex + 1 : 0;

      const [section] = await db.insert(sections)
        .values({
          title,
          pageId,
          content,
          orderIndex
        })
        .returning();

      res.json({ section });
    } catch (error) {
      console.error('Error creating section:', error);
      res.status(500).json({ message: 'Failed to create section' });
    }
  });

  // Get quiz for sharing (without answers)
  app.get('/api/quizzes/:id/share', async (req, res) => {
    try {
      const id = parseInt(req.params.id);

      if (isNaN(id)) {
        return res.status(400).json({ message: 'Invalid quiz ID' });
      }

      const quiz = await db.query.quizzes.findFirst({
        where: eq(quizzes.id, id),
        with: {
          pages: {
            orderBy: (pages, { asc }) => [asc(pages.orderIndex)],
            with: {
              sections: {
                orderBy: (sections, { asc }) => [asc(sections.orderIndex)]
              }
            }
          }
        }
      });

      if (!quiz) {
        return res.status(404).json({ message: 'Quiz not found' });
      }

      res.json({ quiz });
    } catch (error) {
      console.error('Error fetching shared quiz:', error);
      res.status(500).json({ message: 'Failed to fetch shared quiz' });
    }
  });

  // Update section content
  app.put('/api/sections/:id', async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const { content, title } = req.body;

      if (isNaN(id)) {
        return res.status(400).json({ message: 'Invalid section ID' });
      }

      const [section] = await db.update(sections)
        .set({
          content: content || '',
          title: title || '',
          updatedAt: new Date()
        })
        .where(eq(sections.id, id))
        .returning();

      res.json({ section });
    } catch (error) {
      console.error('Error updating section:', error);
      res.status(500).json({ message: 'Failed to update section' });
    }
  });


  // AI content generation endpoint
  app.post('/api/generate-content', async (req, res) => {
    try {
      const { prompt, content } = req.body;

      if (!prompt || !content) {
        return res.status(400).json({ message: 'Prompt and content are required' });
      }

      // For now, return a sample response
      // TODO: Integrate with OpenAI once API key is configured
      res.json({
        content: `
          <div class="quiz-question">
            <p>Question: What is the main concept discussed in the content?</p>
            <select class="quiz-select" data-correct-answer="option1">
              <option value="">Select answer...</option>
              <option value="option1">First concept</option>
              <option value="option2">Second concept</option>
              <option value="option3">Third concept</option>
            </select>
          </div>
        `
      });
    } catch (error) {
      console.error('Error generating content:', error);
      res.status(500).json({ message: 'Failed to generate content' });
    }
  });

  // Delete section
  app.delete('/api/sections/:id', async (req, res) => {
    try {
      const id = parseInt(req.params.id);

      if (isNaN(id)) {
        return res.status(400).json({ message: 'Invalid section ID' });
      }

      await db.delete(sections).where(eq(sections.id, id));

      res.json({ message: 'Section deleted successfully' });
    } catch (error) {
      console.error('Error deleting section:', error);
      res.status(500).json({ message: 'Failed to delete section' });
    }
  });

  // Add section reorder endpoint
  app.put('/api/sections/:id/reorder', async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const { newIndex } = req.body;

      if (isNaN(id)) {
        return res.status(400).json({ message: 'Invalid section ID' });
      }

      // First, get the section to find its pageId
      const section = await db.query.sections.findFirst({
        where: eq(sections.id, id)
      });

      if (!section) {
        return res.status(404).json({ message: 'Section not found' });
      }

      // Get all sections for this page
      const pageSections = await db.query.sections.findMany({
        where: eq(sections.pageId, section.pageId),
        orderBy: (sections, { asc }) => [asc(sections.orderIndex)]
      });

      // Update order indices
      const updates = pageSections.map((s, index) => {
        let newOrderIndex = index;
        if (index === newIndex) {
          // This is where we want to move the dragged section
          return db.update(sections)
            .set({ orderIndex: index })
            .where(eq(sections.id, id));
        } else if (s.id === id) {
          // Skip the dragged section as it's handled above
          return Promise.resolve();
        } else {
          // Update other sections' order indices
          return db.update(sections)
            .set({ orderIndex: index })
            .where(eq(sections.id, s.id));
        }
      });

      await Promise.all(updates.filter(Boolean));

      res.json({ message: 'Section reordered successfully' });
    } catch (error) {
      console.error('Error reordering section:', error);
      res.status(500).json({ message: 'Failed to reorder section' });
    }
  });

  return httpServer;
}