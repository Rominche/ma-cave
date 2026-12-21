import Fastify, { type FastifyInstance } from "fastify";

export interface AppOptions {
  /** Commit Git de l'image (injecté au build Docker), pour savoir ce qui tourne en production. */
  version?: string;
  logger?: boolean;
}

/** Construit l'application sans la démarrer : les tests l'utilisent avec `inject`. */
export function buildApp(options: AppOptions = {}): FastifyInstance {
  const app = Fastify({ logger: options.logger ?? false });
  const version = options.version ?? "dev";

  app.get("/health", async () => ({
    status: "ok",
    service: "ma-cave-api",
    version,
  }));

  return app;
}
