import type { Config } from "@netlify/functions";
import { and, asc, desc, eq, gt, lt, or, sql, count } from "drizzle-orm";
import { db } from "../../db/index.js";
import { scores } from "../../db/schema.js";

const TOTAL_QUESTIONS = 10;

const clean = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "";

const int = (v: unknown, min: number, max: number) => {
  const n = Number(v);
  return Number.isFinite(n) && Number.isInteger(n) && n >= min && n <= max ? n : null;
};

const ranking = [desc(scores.correct), asc(scores.totalTime), asc(scores.createdAt)];

const columns = {
  id: scores.id,
  name: scores.name,
  className: scores.className,
  correct: scores.correct,
  points: scores.points,
  totalTime: scores.totalTime,
  bestStreak: scores.bestStreak,
  leaves: scores.leaves,
  createdAt: scores.createdAt,
};

async function list(req: Request) {
  const url = new URL(req.url);
  const cls = clean(url.searchParams.get("class"), 20);
  const limit = int(url.searchParams.get("limit"), 1, 50) ?? 20;
  const rows = await db
    .select(columns)
    .from(scores)
    .where(cls ? sql`lower(${scores.className}) = lower(${cls})` : undefined)
    .orderBy(...ranking)
    .limit(limit);
  const [{ total }] = await db
    .select({ total: count() })
    .from(scores)
    .where(cls ? sql`lower(${scores.className}) = lower(${cls})` : undefined);
  return Response.json({ rows, total }, { headers: { "cache-control": "no-store" } });
}

async function submit(req: Request) {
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
  const [row] = await db
    .insert(scores)
    .values({ name, className, correct, points, totalTime: time, bestStreak, leaves })
    .returning(columns);

  // Rank = 1 + number of entries strictly ahead of this one.
  const [{ ahead }] = await db
    .select({ ahead: count() })
    .from(scores)
    .where(
      or(
        gt(scores.correct, row.correct),
        and(eq(scores.correct, row.correct), lt(scores.totalTime, row.totalTime)),
        and(eq(scores.correct, row.correct), eq(scores.totalTime, row.totalTime), lt(scores.id, row.id)),
      ),
    );
  const [{ total }] = await db.select({ total: count() }).from(scores);

  return Response.json({ entry: row, rank: Number(ahead) + 1, total: Number(total) }, { status: 201 });
}

export default async (req: Request) => {
  try {
    if (req.method === "GET") return await list(req);
    if (req.method === "POST") return await submit(req);
    return new Response("Method not allowed", { status: 405, headers: { allow: "GET, POST" } });
  } catch (err) {
    console.error("scores API failed", err);
    return Response.json({ error: "Máy chủ đang bận, thử lại sau nhé." }, { status: 500 });
  }
};

export const config: Config = {
  path: "/api/scores",
};
