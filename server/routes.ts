import type { Express } from "express";
import { createServer, type Server } from "http";

export function registerRoutes(app: Express): Server {
  // Content saving endpoint
  app.post('/api/content', async (req, res) => {
    try {
      const { content } = req.body;
      // Allow empty content but not undefined
      if (content === undefined) {
        return res.status(400).json({ message: 'Content field is required in the request body' });
      }

      // In a real app, you'd save this to a database
      // For now, we'll just return success
      res.json({ message: 'Content saved successfully', content });
    } catch (error) {
      console.error('Error saving content:', error);
      res.status(500).json({ message: 'Failed to save content' });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}