import type { Express, Request, Response, NextFunction } from "express";
import { createServer, type Server } from "http";
import { db } from "@db";
import { quizzes, pages, sections } from "@db/schema";
import { eq, desc, asc } from "drizzle-orm";
import { setupAuth } from "./auth";

// Extend express Request type to include auth properties
declare global {
  namespace Express {
    interface User {
      id: number;
      isAdmin: boolean;
    }
  }
}

// Middleware to ensure user is authenticated
const ensureAuthenticated = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  if (req.isAuthenticated()) {
    return next();
  }
  res.status(401).json({ message: "Please log in to access this resource" });
};

// Middleware to ensure user is admin
const ensureAdmin = (req: Request, res: Response, next: NextFunction) => {
  if (!req.isAuthenticated()) {
    return res
      .status(401)
      .json({ message: "Please log in to access this resource" });
  }
  if (!req.user?.isAdmin) {
    return res.status(403).json({ message: "Admin access required" });
  }
  next();
};


export function registerRoutes(app: Express): Server {
  // Get shared quizzes - Must come before the :id route
  app.get('/api/quizzes/shared', async (req, res) => {
    try {
      // No authentication check needed since these are public quizzes
      const sharedQuizzes = await db.query.quizzes.findMany({
        where: eq(quizzes.visibility, 'public'),
        orderBy: (quizzes, { desc }) => [desc(quizzes.createdAt)],
        columns: {
          id: true,
          title: true,
          createdAt: true,
          visibility: true
        }
      });

      res.json({ quizzes: sharedQuizzes });
    } catch (error) {
      console.error('Error fetching shared quizzes:', error);
      res.status(500).json({ message: 'Failed to fetch shared quizzes' });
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

      // Allow access to public quizzes without authentication
      if (quiz.visibility === 'public') {
        return res.json({ quiz });
      }

      // For private quizzes, require authentication
      if (!req.isAuthenticated()) {
        return res.status(401).json({ message: 'Please log in to access this quiz' });
      }

      // For private quizzes, check if user is the owner or admin
      if (quiz.userId !== req.user?.id && !req.user?.isAdmin) {
        return res.status(403).json({ message: 'You do not have permission to access this quiz' });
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
      // Add debug logging
      console.log('GET /api/quizzes - Auth status:', {
        isAuthenticated: req.isAuthenticated(),
        userId: req.user?.id
      });

      // If user is authenticated, return all their quizzes
      if (req.isAuthenticated() && req.user) {
        const allQuizzes = await db.query.quizzes.findMany({
          where: eq(quizzes.userId, req.user.id),
          orderBy: (quizzes, { desc }) => [desc(quizzes.createdAt)],
          columns: {
            id: true,
            title: true,
            createdAt: true,
            updatedAt: true,
            visibility: true,
            userId: true
          }
        });

        console.log('Found quizzes for user:', {
          userId: req.user.id,
          quizCount: allQuizzes.length
        });

        return res.json({ quizzes: allQuizzes });
      }

      // If not authenticated, return only public quizzes
      const publicQuizzes = await db.query.quizzes.findMany({
        where: eq(quizzes.visibility, 'public'),
        orderBy: (quizzes, { desc }) => [desc(quizzes.createdAt)],
        columns: {
          id: true,
          title: true,
          createdAt: true,
          updatedAt: true,
          visibility: true,
          userId: true
        }
      });

      res.json({ quizzes: publicQuizzes });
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

      // For private quizzes, require authentication
      if (quiz.visibility === 'private' && !req.isAuthenticated()) {
        return res.status(401).json({ message: 'Please log in to access this quiz' });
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

  // Save quiz attempt
  app.post('/api/quiz-attempts', async (req, res) => {
    try {
      const { quizId, userId, score, maxScore, pageScores, sectionScores, answers } = req.body;

      if (!quizId || score === undefined || !maxScore) {
        return res.status(400).json({ message: 'Missing required fields' });
      }

      // Check if quiz exists and get its visibility
      const quiz = await db.query.quizzes.findFirst({
        where: eq(quizzes.id, quizId)
      });

      if (!quiz) {
        return res.status(404).json({ message: 'Quiz not found' });
      }

      // For private quizzes, require authentication
      if (quiz.visibility === 'private') {
        if (!req.isAuthenticated()) {
          return res.status(401).json({ message: 'Please log in to submit private quiz attempts' });
        }
        // For private quizzes, ensure the user has permission
        if (quiz.userId !== req.user?.id && !req.user?.isAdmin) {
          return res.status(403).json({ message: 'You do not have permission to take this quiz' });
        }
      }

      // Use authenticated user's ID if available, otherwise null for anonymous attempts
      const submissionUserId = req.isAuthenticated() ? req.user.id : null;

      // For now, just acknowledge the submission
      res.json({
        message: 'Quiz attempt saved successfully',
        attempt: {
          id: Date.now(),
          quizId,
          userId: submissionUserId,
          score,
          maxScore,
          pageScores,
          sectionScores,
          answers
        }
      });
    } catch (error) {
      console.error('Error saving quiz attempt:', error);
      res.status(500).json({ message: 'Failed to save quiz attempt' });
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

  // Update the PUT endpoint to toggle quiz visibility
  app.put('/api/quizzes/:id/visibility', async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const { visibility } = req.body;

      if (isNaN(id)) {
        return res.status(400).json({ message: 'Invalid quiz ID' });
      }

      if (!['public', 'private'].includes(visibility)) {
        return res.status(400).json({ message: 'Invalid visibility value' });
      }

      const [quiz] = await db.update(quizzes)
        .set({ visibility })
        .where(eq(quizzes.id, id))
        .returning();

      res.json({ quiz });
    } catch (error) {
      console.error('Error updating quiz visibility:', error);
      res.status(500).json({ message: 'Failed to update quiz visibility' });
    }
  });

  return createServer(app);
}