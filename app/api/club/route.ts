import { type NextRequest, NextResponse, after } from "next/server";
import {
  authenticate,
  session,
  cookie,
  sessionToken,
  lifetime,
  club,
  recordBotGame,
} from "../../../lib/server";
import { acknowledgeTurn, device, notify, testDevice } from "../../../lib/push";
import { ClubError } from "../../../lib/rules";

export const runtime = "nodejs";
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
export async function GET(req: NextRequest) {
  return handle(req);
}
export async function POST(req: NextRequest) {
  return handle(req);
}

async function handle(req: NextRequest) {
  try {
    let me = session(req.cookies.get(cookie)?.value);
    let body;
    if (req.method === "POST") {
      const origin = req.headers.get("origin");
      if (
        (origin && new URL(origin).host !== req.headers.get("host")) ||
        !req.headers.get("content-type")?.startsWith("application/json")
      ) {
        throw new ClubError("Invalid request.", 403);
      }
      if (Number(req.headers.get("content-length")) > 6000)
        throw new ClubError("Request too large.", 413);
      body = await req.json().catch(() => null);
      if (typeof body?.action !== "string") throw new ClubError("Invalid request.");
      if (body.action === "login") {
        me = await authenticate(
          body.code,
          req.headers.get("x-vercel-forwarded-for")?.split(",")[0] || "local",
        );
      }
      if (body.action === "logout") {
        if (me && body.sub) await device(me, body.sub, true);
        const res = json({ ok: true });
        res.cookies.delete(cookie);
        return res;
      }
    }
    if (!me) throw new ClubError("Enter your access code.", 401);
    if (body?.action === "bot-result") {
      if (await recordBotGame(me, body)) after(() => notify());
      return json({ ok: true });
    }
    if (body?.action === "seen-turn") {
      await acknowledgeTurn(me, body.id, body.ply);
      return json({ ok: true });
    }
    if (body?.action === "test-alert") {
      await testDevice(me, body.sub);
      return json({ ok: true });
    }
    if (body?.action === "subscribe" || body?.action === "unsubscribe") {
      await device(me, body.sub, body.action === "unsubscribe");
      return json({ ok: true });
    }
    const login = body?.action === "login";
    const { data, notice, changed } = await club(me, login ? undefined : body);
    if (changed) after(() => notify(notice));
    const res = json(data);
    if (login)
      res.cookies.set(cookie, sessionToken(me), {
        httpOnly: true,
        secure: !!process.env.VERCEL || req.nextUrl.protocol === "https:",
        sameSite: "lax",
        maxAge: lifetime,
        path: "/",
      });
    return res;
  } catch (e) {
    if (e instanceof ClubError) return json({ error: e.message }, e.status);
    console.error("Club request error", (e as { code?: string }).code ?? "unknown");
    return json({ error: "Couldn’t reach the club. Please try again." }, 503);
  }
}
