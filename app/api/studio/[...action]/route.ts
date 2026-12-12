import { env } from "cloudflare:workers";
import { studio } from "@/lib/studio";
import type { AuthEnv } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const GET = (request: Request) => studio(request, env as AuthEnv);
export const POST = GET;
