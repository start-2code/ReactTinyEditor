import type { Express } from "express";
import { createServer, type Server } from "http";
import { db } from "@db";
import { quizzes, pages, sections } from "@db/schema";
import { eq, desc, asc } from "drizzle-orm";
import { setupAuth } from "./auth";

export function registerRoutes(app: Express): Server {
  // Set up authentication routes and middleware
  setupAuth(app);

  // Save quiz content
  app.post('/api/quizzes', async (req, res) => {
    try {
      const { content, title = 'Untitled Quiz' } = req.body;

      if (!req.isAuthenticated()) {
        return res.status(401).json({ message: 'You must be logged in to create a quiz' });
      }

      if (content === undefined) {
        return res.status(400).json({ message: 'Content field is required in the request body' });
      }

      // Generate a unique slug
      const slug = `quiz-${Date.now()}`;

      // Insert new quiz
      const [quiz] = await db.insert(quizzes)
        .values({
          userId: req.user.id,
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

      res.json({ page });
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

  const httpServer = createServer(app);
  return httpServer;
}