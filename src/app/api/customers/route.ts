import { NextResponse } from "next/server"
import { customersRepo } from "@/lib/db/repo"
import { withApiLogging } from "@/lib/server-logger"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

async function handleGET(req: Request) {
  const url = new URL(req.url)
  const num = (k: string, d: number) => {
    const v = Number(url.searchParams.get(k))
    return Number.isFinite(v) && v > 0 ? v : d
  }
  try {
    const result = await customersRepo.listCustomers({
      page: num("page", 1),
      pageSize: num("pageSize", 50),
      q: url.searchParams.get("q"),
      sort: url.searchParams.get("sort"),
    })
    return NextResponse.json(result)
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load customers", customers: [], total: 0 },
      { status: 500 },
    )
  }
}

export const GET = withApiLogging("api.customers.list", handleGET)
