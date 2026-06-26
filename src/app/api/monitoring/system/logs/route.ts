import { NextResponse } from "next/server"
import Docker from "dockerode"

const docker = new Docker({ socketPath: "/var/run/docker.sock" })

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const id = searchParams.get("id")
    const tail = searchParams.get("tail") || "1000"
    const since = searchParams.get("since")
    const until = searchParams.get("until")
    const follow = searchParams.get("follow") === "true"

    if (!id) {
      return NextResponse.json({ error: "Container ID is required" }, { status: 400 })
    }

    const container = docker.getContainer(id)
    const info = await container.inspect()
    const isTty = info.Config.Tty
    
    const options: any = {
      stdout: true,
      stderr: true,
      timestamps: true,
      follow: follow
    }

    if (tail !== "all") options.tail = parseInt(tail)
    if (since) options.since = parseInt(since)
    if (until) options.until = parseInt(until)

    const logStream = await container.logs(options) as any // Incoming stream

    const stream = new ReadableStream({
      start(controller) {
        logStream.on("data", (chunk: Buffer) => {
          if (isTty) {
            controller.enqueue(chunk.toString("utf8"))
          } else {
            let offset = 0
            while (offset < chunk.length) {
              const type = chunk[offset]
              if ((type === 1 || type === 2) && offset + 8 <= chunk.length) {
                const length = chunk.readUInt32BE(offset + 4)
                if (offset + 8 + length <= chunk.length) {
                  controller.enqueue(chunk.toString("utf8", offset + 8, offset + 8 + length))
                  offset += 8 + length
                  continue
                }
              }
              controller.enqueue(chunk.toString("utf8"))
              break
            }
          }
        })

        logStream.on("end", () => controller.close())
        logStream.on("error", (err: any) => controller.error(err))

        req.signal.addEventListener("abort", () => {
          logStream.destroy()
        })
      }
    })

    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache",
        "Connection": "keep-alive"
      },
    })
  } catch (error: any) {
    console.error("Logs error:", error)
    return NextResponse.json(
      { error: "Failed to fetch logs", details: error.message },
      { status: 500 }
    )
  }
}
