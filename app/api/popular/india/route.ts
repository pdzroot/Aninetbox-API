import { NextRequest } from "next/server";
import { GET as popularGET, OPTIONS as popularOPTIONS } from "@/app/api/popular/route";

export const dynamic = "force-dynamic";
export { popularOPTIONS as OPTIONS };

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  if (!url.searchParams.has("region")) {
    url.searchParams.set("region", "IN");
  }
  return popularGET(new NextRequest(url.toString(), { headers: request.headers, method: "GET" }));
}
