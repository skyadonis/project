interface Env {
  DB: D1Database;
}

const TOTAL_QUESTIONS = 10;

const clean = (v: unknown, max: number) =>
  typeof v === "string"
    ? v.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max)
    : "";

const int = (v: unknown, min: number, max: number) => {
  const n = Number(v);
  return Number.isFinite(n) && Number.isInteger(n) && n >= min && n <= max ? n : null;
};

const COLUMNS = `id, name, class_name AS className, correct, points,
  total_time AS totalTime, best_streak AS bestStreak, leaves, created_at AS createdAt`;
const RANKING = `ORDER BY correct DESC, total_time ASC, created_at ASC, id ASC`;

async function list(req: Request, env: Env) {
  const url = new URL(req.url);
  const cls = clean(url.searchParams.get("class"), 20).toLowerCase();
  const limit = int(url.searchParams.get("limit"), 1, 50) ?? 20;
  const where = cls ? "WHERE class_key = ?1" : "";

  const rowsStmt = cls
    ? env.DB.prepare(`SELECT ${COLUMNS} FROM scores ${where} ${RANKING} LIMIT ?2`).bind(cls, limit)
    : env.DB.prepare(`SELECT ${COLUMNS} FROM scores ${RANKING} LIMIT ?1`).bind(limit);
  const totalStmt = cls
    ? env.DB.prepare(`SELECT COUNT(*) AS total FROM scores ${where}`).bind(cls)
    : env.DB.prepare(`SELECT COUNT(*) AS total FROM scores`);

  const [rowsRes, totalRes] = await env.DB.batch([rowsStmt, totalStmt]);
  const total = Number((totalRes.results[0] as { total: number }).total);
  return Response.json({ rows: rowsRes.results, total }, { headers: { "cache-control": "no-store" } });
}

async function submit(req: Request, env: Env) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Dữ liệu không hợp lệ." }, { status: 400 });
  }

  const name = clean(body.name, 24);
  const className = clean(body.className, 20);
  const correct = int(body.correct, 0, TOTAL_QUESTIONS);
  const points = int(body.points, 0, 20000);
  const bestStreak = int(body.bestStreak, 0, TOTAL_QUESTIONS);
  const leaves = int(body.leaves, 0, 999);
  const totalTime = Number(body.totalTime);

  if (!name) return Response.json({ error: "Hãy nhập tên của bạn." }, { status: 400 });
  if (
    correct === null || points === null || bestStreak === null || leaves === null ||
    !Number.isFinite(totalTime) || totalTime < 0.5 || totalTime > 7200 || bestStreak > correct
  ) {
    return Response.json({ error: "Kết quả không hợp lệ." }, { status: 400 });
  }

  const time = Math.round(totalTime * 100) / 100;
  const row = await env.DB
    .prepare(
      `INSERT INTO scores (name, class_name, class_key, correct, points, total_time, best_streak, leaves)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
       RETURNING ${COLUMNS}`,
    )
    .bind(name, className, className.toLowerCase(), correct, points, time, bestStreak, leaves)
    .first<{ id: number; correct: number; totalTime: number }>();
  if (!row) throw new Error("insert returned no row");

  // Rank = 1 + number of entries strictly ahead of this one.
  const [aheadRes, totalRes] = await env.DB.batch([
    env.DB
      .prepare(
        `SELECT COUNT(*) AS ahead FROM scores
         WHERE correct > ?1
            OR (correct = ?1 AND total_time < ?2)
            OR (correct = ?1 AND total_time = ?2 AND id < ?3)`,
      )
      .bind(row.correct, row.totalTime, row.id),
    env.DB.prepare(`SELECT COUNT(*) AS total FROM scores`),
  ]);
  const ahead = Number((aheadRes.results[0] as { ahead: number }).ahead);
  const total = Number((totalRes.results[0] as { total: number }).total);

  return Response.json({ entry: row, rank: ahead + 1, total }, { status: 201 });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(req.url);
    if (pathname !== "/api/scores") {
      return Response.json({ error: "Not found" }, { status: 404 });
    }
    try {
      if (req.method === "GET") return await list(req, env);
      if (req.method === "POST") return await submit(req, env);
      return new Response("Method not allowed", { status: 405, headers: { allow: "GET, POST" } });
    } catch (err) {
      console.error("scores API failed", err);
      return Response.json({ error: "Máy chủ đang bận, thử lại sau nhé." }, { status: 500 });
    }
  },
} satisfies ExportedHandler<Env>;
