// app/api/ws/route.ts
import { NextRequest } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

// Tell Next that this route always runs on the server (no SSG)
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  // Upgrade only if it's a WebSocket
  if (req.headers.get("upgrade")?.toLowerCase() !== "websocket") {
    return new Response("Expected WebSocket", { status: 400 });
  }

  // Access Cloudflare bindings via getCloudflareContext
  const { env } = getCloudflareContext();
  if (!env?.MY_DURABLE_OBJECT) {
    return new Response("Durable Object binding missing", { status: 500 });
  }

  // Derive session id from query (or assign a new one)
  const url = new URL(req.url);
  const sid = url.searchParams.get("sid") || crypto.randomUUID();

  // Create a DO stub and connect the WebSocket
  const id = env.MY_DURABLE_OBJECT.idFromName(sid);
  const stub = env.MY_DURABLE_OBJECT.get(id);

  // Create a WebSocket pair (client/server)
  const pair = new WebSocketPair();
  const client = pair[0];
  const server = pair[1];

  // Forward one end of the pair to the DO via fetch with upgrade
  await stub.fetch("https://do.chat", {
    method: "GET",
    headers: { Upgrade: "websocket" },
    // @ts-expect-error – extra param allowed in workerd
    webSocket: server,
  });

  // Return the client side as the upgrade response
  return new Response(null, { status: 101, webSocket: client });
}
