import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { setupVite, serveStatic, log } from "./vite";
import { createServer } from "http";

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "…";
      }

      log(logLine);
    }
  });

  next();
});

async function startServer(port: number, maxRetries = 3): Promise<void> {
  let currentTry = 0;

  while (currentTry < maxRetries) {
    try {
      // Create HTTP server
      const server = createServer(app);

      // Register routes
      registerRoutes(app);

      // Error handling middleware
      app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
        const status = err.status || err.statusCode || 500;
        const message = err.message || "Internal Server Error";
        res.status(status).json({ message });
        throw err;
      });

      // Setup Vite in development
      if (app.get("env") === "development") {
        await setupVite(app, server);
      } else {
        serveStatic(app);
      }

      // Try to start server
      await new Promise<void>((resolve, reject) => {
        server.listen(port, "0.0.0.0")
          .once('listening', () => {
            log(`Server started successfully on port ${port}`);
            resolve();
          })
          .once('error', (error: NodeJS.ErrnoException) => {
            if (error.code === 'EADDRINUSE') {
              log(`Port ${port} is in use, trying next port...`);
              server.close();
              reject(error);
            } else {
              reject(error);
            }
          });

        // Set up graceful shutdown
        const shutdown = () => {
          log('Shutting down gracefully...');
          server.close(() => {
            log('Server closed');
            process.exit(0);
          });

          // Force shutdown after 10 seconds
          setTimeout(() => {
            log('Forcing shutdown after timeout');
            process.exit(1);
          }, 10000);
        };

        process.on('SIGTERM', shutdown);
        process.on('SIGINT', shutdown);
      });

      // If we reach here, server started successfully
      return;

    } catch (error) {
      currentTry++;
      if (error instanceof Error && 'code' in error && error.code === 'EADDRINUSE') {
        if (currentTry === maxRetries) {
          log(`Failed to start server after ${maxRetries} attempts`);
          throw error;
        }
        // Try next port
        port++;
      } else {
        // For other errors, throw immediately
        throw error;
      }
    }
  }
}

// Start server
(async () => {
  try {
    const initialPort = 5000;
    await startServer(initialPort);
  } catch (error) {
    log(`Fatal error starting server: ${error}`);
    process.exit(1);
  }
})();