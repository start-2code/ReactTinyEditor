import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { setupVite, serveStatic, log } from "./vite";
import { createServer } from "http";
import { setupAuth } from "./auth";

const app = express();
// Body parsing middleware must come first
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// Setup authentication
setupAuth(app);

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

(async () => {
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
    });

    // Setup Vite in development
    if (app.get("env") === "development") {
      await setupVite(app, server);
    } else {
      serveStatic(app);
    }

    // Use configurable port with fallback, trying multiple ports if needed
    let port = Number(process.env.PORT) || 3000;
    const maxPortAttempts = 10;
    let portAttempt = 0;

    const startServer = () => {
      server.listen(port, '0.0.0.0', () => {
        log(`Server started successfully on port ${port}`);
      });
    };

    server.on('error', (error: any) => {
      if (error.code === 'EADDRINUSE') {
        if (portAttempt < maxPortAttempts) {
          portAttempt++;
          port++;
          log(`Port ${port - 1} is in use, trying port ${port}...`);
          server.close();
          startServer();
        } else {
          log(`Failed to find an available port after ${maxPortAttempts} attempts`);
          process.exit(1);
        }
      } else {
        log(`Server error: ${error.message}`);
        process.exit(1);
      }
    });

    startServer();

    // Set up graceful shutdown
    process.on('SIGTERM', () => {
      log('SIGTERM received. Shutting down gracefully...');
      server.close(() => {
        log('Server closed');
        process.exit(0);
      });
    });

  } catch (error) {
    log(`Fatal error starting server: ${error}`);
    process.exit(1);
  }
})();