import { NextResponse } from "next/server"
import Docker from "dockerode"

const docker = new Docker({ socketPath: "/var/run/docker.sock" })

export async function GET() {
  try {
    const [info, containers] = await Promise.all([
      docker.info(),
      docker.listContainers({ all: true }),
    ])

    // Get stats for all running containers
    const runningContainers = containers.filter((c) => c.State === "running")
    const containerStats = await Promise.all(
      runningContainers.map(async (c) => {
        const container = docker.getContainer(c.Id)
        try {
          const stats = await container.stats({ stream: false })
          // Calculate CPU %
          let cpuPercent = 0
          const cpuDelta = stats.cpu_stats?.cpu_usage?.total_usage - stats.precpu_stats?.cpu_usage?.total_usage
          const systemDelta = stats.cpu_stats?.system_cpu_usage - stats.precpu_stats?.system_cpu_usage
          if (systemDelta > 0 && cpuDelta > 0) {
            cpuPercent = (cpuDelta / systemDelta) * (stats.cpu_stats?.online_cpus || 1) * 100
          }
          
          // Calculate Memory %
          let memUsage = stats.memory_stats?.usage || 0
          const memLimit = stats.memory_stats?.limit || 1
          if (stats.memory_stats?.stats?.cache) {
             memUsage -= stats.memory_stats.stats.cache
          }
          const memPercent = (memUsage / memLimit) * 100
          
          // Block IO
          let diskRead = 0
          let diskWrite = 0
          const ioServiceBytes = stats.blkio_stats?.io_service_bytes_recursive || []
          ioServiceBytes.forEach((io: any) => {
            if (io.op === 'read' || io.op === 'Read') diskRead += io.value
            if (io.op === 'write' || io.op === 'Write') diskWrite += io.value
          })

          return {
            id: c.Id,
            cpuPercent,
            memUsage,
            memLimit,
            memPercent,
            netRx: Object.values(stats.networks || {}).reduce((acc: any, val: any) => acc + val.rx_bytes, 0),
            netTx: Object.values(stats.networks || {}).reduce((acc: any, val: any) => acc + val.tx_bytes, 0),
            diskRead,
            diskWrite,
            pids: stats.pids_stats?.current || 0,
          }
        } catch (e) {
          return { id: c.Id, error: true }
        }
      })
    )

    return NextResponse.json({
      info: {
        Containers: info.Containers,
        ContainersRunning: info.ContainersRunning,
        ContainersPaused: info.ContainersPaused,
        ContainersStopped: info.ContainersStopped,
        Images: info.Images,
        NCPU: info.NCPU,
        MemTotal: info.MemTotal,
        OperatingSystem: info.OperatingSystem,
        OSVersion: info.OSVersion,
        OSType: info.OSType,
        Architecture: info.Architecture,
        KernelVersion: info.KernelVersion,
        ServerVersion: info.ServerVersion,
        DockerRootDir: info.DockerRootDir,
        Driver: info.Driver,
        Name: info.Name,
      },
      containers: containers.map((c) => {
        const stats = containerStats.find((s) => s.id === c.Id)
        return {
          id: c.Id.substring(0, 12),
          name: c.Names[0]?.replace("/", "") || "unknown",
          image: c.Image,
          state: c.State,
          status: c.Status,
          created: c.Created,
          ports: c.Ports,
          mounts: c.Mounts?.length || 0,
          stats: stats && !stats.error ? stats : null,
        }
      }),
    })
  } catch (error: any) {
    console.error("Docker monitoring error:", error)
    return NextResponse.json(
      { error: "Failed to connect to Docker socket or fetch stats.", details: error.message },
      { status: 500 }
    )
  }
}
