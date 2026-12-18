// Local preview mode only: serves and saves data/seed.json so the app can run
// without Supabase. Disabled whenever Supabase is configured or in production.
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const FILE = join(process.cwd(), "data", "seed.json");
const enabled = () => !process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NODE_ENV !== "production";

export async function GET() {
  if (!enabled()) return new Response("Not found", { status: 404 });
  try {
    return new Response(await readFile(FILE, "utf8"), { headers: { "content-type": "application/json" } });
  } catch {
    return new Response("No data/seed.json", { status: 404 });
  }
}

export async function POST(req: Request) {
  if (!enabled()) return new Response("Not found", { status: 404 });
  await writeFile(FILE, await req.text());
  return new Response("ok");
}
