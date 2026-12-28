import { NextRequest } from "next/server";
import { GET as trendingGET, OPTIONS as trendingOPTIONS } from "@/app/api/trending/route";

export const dynamic = "force-dynamic";
export { trendingOPTIONS as OPTIONS };

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  if (!url.searchParams.has("region")) {
    url.searchParams.set("region", "IN");
  }
  return trendingGET(new NextRequest(url.toString(), { headers: request.headers, method: "GET" }));
}
