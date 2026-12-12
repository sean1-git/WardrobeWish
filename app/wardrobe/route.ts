import { secureResponse } from "@/lib/security";
import { wardrobeHtml } from "@/lib/wardrobe-html";
export const dynamic = "force-dynamic";
export function GET(request: Request) {
  return secureResponse(new Response(wardrobeHtml, { headers: { "Content-Type": "text/html; charset=utf-8" } }), request);
}
