const { createServer } = require("node:http");
const { once } = require("node:events");
const { resolve } = require("node:path");
const { host } = require("./local-network");

const port = 5173;
let vite;
let starting;
let closing = false;
const http = createServer((request, response) => {
  if (vite && !closing) return vite.middlewares(request, response);
  response.writeHead(503, { "content-type": "text/plain; charset=utf-8" });
  response.end("Accord is preparing the local deployment. Reload shortly.\n");
});

async function close() {
  if (closing) return;
  closing = true;
  try {
    await starting?.catch(() => {});
    await vite?.close();
    if (http.listening) {
      await new Promise((done) => {
        http.close(done);
        http.closeAllConnections();
      });
    }
  } finally {
    if (process.connected) process.disconnect();
  }
}

function fail(error) {
  const detail = error.code === "EADDRINUSE"
    ? `Port ${port} is already in use on ${host}. Stop that frontend from its own terminal.`
    : error.message;
  if (process.connected) process.send({ error: detail });
  process.exitCode = 1;
  void close();
}

async function loadVite() {
  const { createServer: createViteServer } = await import("vite");
  vite = await createViteServer({
    root: resolve("frontend"),
    server: { middlewareMode: true, hmr: { server: http } },
  });
  if (process.connected) process.send({ url: `http://${host}:${port}/` });
}

process.on("message", (message) => {
  if (message === "close") void close();
  if (message === "start" && !closing) {
    starting = loadVite();
    starting.catch(fail);
  }
});
process.once("disconnect", () => void close());
http.listen(port, host);
once(http, "listening").then(() => {
  if (process.connected) process.send({ listening: true });
}, fail);
