import { env } from "cloudflare:workers";
import { wardrobe } from "@/lib/wardrobe";
import type { EmailEnv } from "@/lib/email";
export const dynamic = "force-dynamic";
export const GET = (request: Request) => wardrobe(request, env as EmailEnv);
export const POST = GET;
