import { env } from "cloudflare:workers";
import { ingestPrice, type PriceEnv } from "@/lib/price-observations";
export const dynamic = "force-dynamic";
export const POST = (request: Request) => ingestPrice(request, env as PriceEnv);
