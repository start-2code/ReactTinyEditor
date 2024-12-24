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
      throw err;
    });

    // Setup Vite in development
    if (app.get("env") === "development") {
      await setupVite(app, server);
    } else {
      serveStatic(app);
    }

    // Try available ports
    const ports = [5000, 5001, 5002, 5003];
    let started = false;

    for (const port of ports) {
      try {
        await new Promise((resolve, reject) => {
          server.listen(port, "0.0.0.0")
            .once('listening', () => {
              log(`Server started successfully on port ${port}`);
              started = true;
              resolve(true);
            })
            .once('error', (error: any) => {
              if (error.code === 'EADDRINUSE') {
                log(`Port ${port} is in use, trying next port...`);
                resolve(false);
              } else {
                reject(error);
              }
            });
        });

        if (started) break;
      } catch (error) {
        log(`Error starting server on port ${port}: ${error}`);
      }
    }

    if (!started) {
      throw new Error('Failed to start server on any available port');
    }
  } catch (error) {
    log(`Fatal error starting server: ${error}`);
    process.exit(1);
  }
})();