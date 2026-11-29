import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { app } from "./app";

const port = Number(process.env.PORT ?? 4174);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be a valid TCP port");
}

app.use("/*", serveStatic({ root: "./dist" }));

serve(
  {
    fetch: app.fetch,
    hostname: "127.0.0.1",
    port,
  },
  (info) => {
    // Deliberately omit the host, user inputs, and request data from startup output.
    console.info(`Sticker Box offline demo listening on local port ${info.port}`);
  },
);
