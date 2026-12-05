import http from "node:http";
import { pathToFileURL } from "node:url";
import {
  DemoRpcError,
  createDemoState,
  handleDemoRpc,
  type DemoRole,
  type DemoState,
} from "../lib/fiber/demo-rail";

/**
 * HTTP wrapper around the shared demo rail in `lib/fiber/demo-rail.ts`.
 *
 * The rail itself is transport-free so a serverless deployment can call it in
 * process (`FIBER_RPC_URL=demo`). This script exposes the same state over two
 * JSON-RPC ports for local development and the mock end-to-end test, so both
 * transports run identical logic.
 */

function createServer(state: DemoState, role: DemoRole): http.Server {
  return http.createServer((request, response) => {
    if (request.method !== "POST") {
      response.writeHead(405, { "content-type": "text/plain" });
      response.end("POST only");
      return;
    }

    let body = "";
    request.on("data", (chunk) => {
      body += chunk.toString();
    });
    request.on("end", () => {
      let id: unknown = null;
      try {
        const payload = JSON.parse(body) as {
          id?: unknown;
          method?: string;
          params?: unknown;
        };
        id = payload.id ?? null;
        if (typeof payload.method !== "string") {
          throw new DemoRpcError(-32600, "method is required");
        }
        const result = handleDemoRpc(state, role, payload.method, payload.params);
        response.writeHead(200, { "content-type": "application/json" });
        response.end(JSON.stringify({ jsonrpc: "2.0", id, result }));
      } catch (error) {
        const rpcError =
          error instanceof DemoRpcError
            ? error
            : new DemoRpcError(-32603, error instanceof Error ? error.message : "internal error");
        response.writeHead(200, { "content-type": "application/json" });
        response.end(
          JSON.stringify({
            jsonrpc: "2.0",
            id,
            error: { code: rpcError.code, message: rpcError.message },
          }),
        );
      }
    });
  });
}

function listen(server: http.Server, port: number): Promise<void> {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve());
  });
}

function closeServer(server: http.Server): Promise<void> {
  return new Promise((resolve) => {
    if (!server.listening) {
      resolve();
      return;
    }
    server.close(() => resolve());
  });
}

export type MockFiber = {
  escrowUrl: string;
  payerUrl: string;
  close: () => Promise<void>;
};

export async function startMockFiber(
  options: { escrowPort?: number; payerPort?: number } = {},
): Promise<MockFiber> {
  const state = createDemoState();
  const escrowPort = options.escrowPort ?? 18227;
  const payerPort = options.payerPort ?? 18228;
  const escrowServer = createServer(state, "escrow");
  const payerServer = createServer(state, "payer");

  await Promise.all([listen(escrowServer, escrowPort), listen(payerServer, payerPort)]);

  return {
    escrowUrl: `http://127.0.0.1:${escrowPort}`,
    payerUrl: `http://127.0.0.1:${payerPort}`,
    close: async () => {
      await Promise.all([closeServer(escrowServer), closeServer(payerServer)]);
    },
  };
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(entry).href) {
  startMockFiber()
    .then((mock) => {
      process.stdout.write(
        `[mock-fiber] escrow ${mock.escrowUrl}\n[mock-fiber] payer ${mock.payerUrl}\n`,
      );
      const shutdown = () => {
        void mock.close().then(() => process.exit(0));
      };
      process.on("SIGINT", shutdown);
      process.on("SIGTERM", shutdown);
    })
    .catch((error) => {
      process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
      process.exit(1);
    });
}
