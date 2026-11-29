// Мінімальний сервер для гри «Дурак»: роздає durak.html і передає стан між гравцями. Без залежностей.
const http = require("http"), fs = require("fs"), path = require("path"), os = require("os");
const PORT = process.env.PORT || 3000;
const rooms = new Map(); // назва кімнати -> Map(id -> {res, presence})

function broadcast(name) {
  const r = rooms.get(name);
  if (!r) return;
  const data = "data: " + JSON.stringify([...r].map(([id, c]) => ({ id, presence: c.presence }))) + "\n\n";
  for (const c of r.values()) c.res.write(data);
}

http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  if (u.pathname === "/events") {
    const name = u.searchParams.get("room") || "", id = u.searchParams.get("id") || "";
    if (!/^[a-z0-9][a-z0-9_.-]{0,47}$/.test(name) || !/^[a-z0-9]{4,16}$/.test(id)) { res.writeHead(400); return res.end(); }
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive", "X-Accel-Buffering": "no" });
    res.write(": ok\n\n");
    if (!rooms.has(name)) rooms.set(name, new Map());
    rooms.get(name).set(id, { res, presence: {} });
    broadcast(name);
    const ka = setInterval(() => res.write(": ka\n\n"), 20000);
    req.on("close", () => {
      clearInterval(ka);
      const r = rooms.get(name);
      if (r) { r.delete(id); if (r.size) broadcast(name); else rooms.delete(name); }
    });
    return;
  }
  if (u.pathname === "/presence" && req.method === "POST") {
    let b = "";
    req.on("data", d => { b += d; if (b.length > 40000) req.destroy(); });
    req.on("end", () => {
      try {
        const { room, id, patch } = JSON.parse(b);
        const c = rooms.get(room)?.get(id);
        if (c && patch && typeof patch === "object") {
          for (const k of Object.keys(patch)) { if (patch[k] === null) delete c.presence[k]; else c.presence[k] = patch[k]; }
          broadcast(room);
        }
      } catch (e) {}
      res.writeHead(204); res.end();
    });
    return;
  }
  fs.readFile(path.join(__dirname, "durak.html"), (e, d) => {
    if (e) { res.writeHead(500); return res.end("durak.html не знайдено поруч із server.js"); }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); res.end(d);
  });
}).listen(PORT, "0.0.0.0", () => {
  console.log("Дурак запущено: http://localhost:" + PORT);
  for (const list of Object.values(os.networkInterfaces()))
    for (const i of list) if (i.family === "IPv4" && !i.internal) console.log("Для друзів у вашій мережі: http://" + i.address + ":" + PORT);
});
