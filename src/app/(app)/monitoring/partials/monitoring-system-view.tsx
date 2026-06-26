"use client"

import { useEffect, useState, useRef, useMemo } from "react"
import { RefreshCw, Server, Cpu, HardDrive, MemoryStick, Activity, TerminalSquare, ArrowLeft, Search, Filter, Play, Square } from "lucide-react"
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Badge } from "@/components/ui/badge"
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { useMonitoringResource } from "@/hooks/useMonitoringResource"
import { useI18n } from "@/lib/i18n"
import { MonitoringState } from "./monitoring-state"
import { formatBytes } from "@/lib/utils"

export function MonitoringSystemView() {
  const { t } = useI18n()
  const { data, loading, error, refetch } = useMonitoringResource<any>("/api/monitoring/system")
  const [history, setHistory] = useState<any[]>([])
  
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedContainerId, setSelectedContainerId] = useState<string | null>(null)
  
  // Logs State
  const [containerLogs, setContainerLogs] = useState<string>("")
  const [logsLoading, setLogsLoading] = useState(false)
  const [logTimeRange, setLogTimeRange] = useState("15m")
  const [logSearch, setLogSearch] = useState("")
  const [liveFollow, setLiveFollow] = useState(false)
  const logsEndRef = useRef<HTMLDivElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    if (data?.containers && data?.info) {
      setHistory((prev) => {
        const next = [...prev, {
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }),
          containers: data.containers
        }]
        return next.length > 1440 ? next.slice(next.length - 1440) : next
      })
    }
  }, [data])

  // Fetch Logs Logic
  const fetchLogs = () => {
    if (!selectedContainerId) return

    if (abortRef.current) abortRef.current.abort()
    abortRef.current = new AbortController()

    setLogsLoading(true)
    setContainerLogs("")

    let since = ""
    const now = Math.floor(Date.now() / 1000)
    if (logTimeRange === "15m") since = (now - 15 * 60).toString()
    if (logTimeRange === "1h") since = (now - 60 * 60).toString()
    if (logTimeRange === "24h") since = (now - 24 * 60 * 60).toString()

    const url = new URL(window.location.origin + `/api/monitoring/system/logs`)
    url.searchParams.set("id", selectedContainerId)
    url.searchParams.set("follow", liveFollow ? "true" : "false")
    url.searchParams.set("tail", "10000")
    if (since) url.searchParams.set("since", since)

    fetch(url.toString(), { signal: abortRef.current.signal })
      .then(async (res) => {
        setLogsLoading(false)
        if (!res.body) return
        const reader = res.body.getReader()
        const decoder = new TextDecoder("utf-8")
        let done = false
        while (!done) {
          const { value, done: readerDone } = await reader.read()
          done = readerDone
          if (value) {
            const text = decoder.decode(value, { stream: true })
            setContainerLogs(prev => prev + text)
          }
        }
      }).catch(err => {
        if (err.name !== "AbortError") setLogsLoading(false)
      })
  }

  // Refetch logs when container, time range, or live tail setting changes
  useEffect(() => {
    if (selectedContainerId) {
      fetchLogs()
    } else {
      setContainerLogs("")
      if (abortRef.current) abortRef.current.abort()
    }
    return () => {
      if (abortRef.current) abortRef.current.abort()
    }
  }, [selectedContainerId, logTimeRange, liveFollow])

  // Auto-scroll logic if following
  useEffect(() => {
    if (containerLogs && liveFollow) {
      logsEndRef.current?.scrollIntoView({ behavior: "smooth" })
    }
  }, [containerLogs, liveFollow])

  const filteredLogs = useMemo(() => {
    if (!logSearch) return containerLogs
    return containerLogs.split('\n').filter(line => line.toLowerCase().includes(logSearch.toLowerCase())).join('\n')
  }, [containerLogs, logSearch])

  if (!data && !history.length) return <MonitoringState loading={loading} error={error} />

  const info = data?.info
  const containers = data?.containers || []
  const selectedContainer = selectedContainerId ? containers.find((c: any) => c.id === selectedContainerId) : null

  // Process history for charts
  const chartData = history.map(h => {
    let cpu = 0, ram = 0, rx = 0, tx = 0
    if (selectedContainerId) {
      const c = h.containers.find((c: any) => c.id === selectedContainerId)
      if (c?.stats) {
        cpu = c.stats.cpuPercent || 0
        ram = c.stats.memPercent || 0
        rx = c.stats.netRx / (1024 * 1024)
        tx = c.stats.netTx / (1024 * 1024)
      }
    } else {
      const memLimit = info?.MemTotal || 1
      cpu = h.containers.reduce((acc: number, c: any) => acc + (c.stats?.cpuPercent || 0), 0)
      const memBytes = h.containers.reduce((acc: number, c: any) => acc + (c.stats?.memUsage || 0), 0)
      ram = (memBytes / memLimit) * 100
      rx = h.containers.reduce((acc: number, c: any) => acc + (c.stats?.netRx || 0), 0) / (1024 * 1024)
      tx = h.containers.reduce((acc: number, c: any) => acc + (c.stats?.netTx || 0), 0) / (1024 * 1024)
    }
    return { 
      time: h.time, 
      cpu: Number(cpu.toFixed(1)), 
      ram: Number(ram.toFixed(1)), 
      rx: Number(rx.toFixed(2)), 
      tx: Number(tx.toFixed(2)) 
    }
  })

  const cpuRamConfig = {
    cpu: { label: selectedContainerId ? "Container CPU %" : "Total CPU %", color: "var(--chart-1)" },
    ram: { label: selectedContainerId ? "Container RAM %" : "Total RAM %", color: "var(--chart-2)" },
  }

  const networkConfig = {
    rx: { label: "Network Rx (MB)", color: "var(--chart-3)" },
    tx: { label: "Network Tx (MB)", color: "var(--chart-4)" },
  }

  const filteredContainers = containers.filter((c: any) => 
    c.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    c.image.toLowerCase().includes(searchQuery.toLowerCase())
  )

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="bg-primary/10 p-2 rounded-lg text-primary ring-1 ring-primary/20">
            <Activity className="size-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight">
              {selectedContainerId ? `Inspecting: ${selectedContainer?.name}` : "System Overview"}
            </h2>
            <p className="text-sm text-muted-foreground">
              {selectedContainerId ? "Deep dive into container metrics and live logs" : "Real-time host and container fleet telemetry"}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          {selectedContainerId && (
            <Button variant="outline" onClick={() => setSelectedContainerId(null)} className="shadow-sm">
              <ArrowLeft className="size-4 mr-2" /> Fleet View
            </Button>
          )}
          <Button variant="default" onClick={refetch} className="shadow-sm">
            <RefreshCw className="size-4 mr-2" /> Sync Data
          </Button>
        </div>
      </div>

      {!selectedContainerId && info && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="bg-gradient-to-br from-card to-card/50 shadow-sm border-muted">
            <CardContent className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-medium text-muted-foreground">Docker Engine</h3>
                <div className="p-2 bg-blue-500/10 text-blue-500 rounded-md ring-1 ring-blue-500/20"><Server className="size-4" /></div>
              </div>
              <div className="text-3xl font-bold tracking-tighter">v{info.ServerVersion}</div>
              <p className="text-xs text-muted-foreground mt-2 truncate">Host: {info.Name}</p>
              <div className="mt-3 flex gap-2 text-[10px] text-muted-foreground flex-wrap">
                <span className="bg-muted px-2 py-0.5 rounded shadow-sm">{info.Driver}</span>
                <span className="bg-muted px-2 py-0.5 rounded shadow-sm">Linux</span>
              </div>
            </CardContent>
          </Card>
          <Card className="bg-gradient-to-br from-card to-card/50 shadow-sm border-muted">
            <CardContent className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-medium text-muted-foreground">Host Hardware</h3>
                <div className="p-2 bg-emerald-500/10 text-emerald-500 rounded-md ring-1 ring-emerald-500/20"><Cpu className="size-4" /></div>
              </div>
              <div className="text-3xl font-bold tracking-tighter">{info.NCPU} Core</div>
              <p className="text-xs text-muted-foreground mt-2">{formatBytes(info.MemTotal)} Total RAM</p>
              <div className="mt-3 flex gap-2 text-[10px] text-muted-foreground flex-wrap">
                <span className="bg-muted px-2 py-0.5 rounded shadow-sm">{info.OperatingSystem}</span>
                <span className="bg-muted px-2 py-0.5 rounded shadow-sm">{info.Architecture}</span>
              </div>
            </CardContent>
          </Card>
          <Card className="bg-gradient-to-br from-card to-card/50 shadow-sm border-muted">
            <CardContent className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-medium text-muted-foreground">Active Containers</h3>
                <div className="p-2 bg-amber-500/10 text-amber-500 rounded-md ring-1 ring-amber-500/20"><Activity className="size-4" /></div>
              </div>
              <div className="flex items-baseline gap-2">
                <div className="text-3xl font-bold tracking-tighter">{info.ContainersRunning}</div>
                <div className="text-sm text-muted-foreground font-medium">/ {info.Containers}</div>
              </div>
              <div className="mt-4 flex gap-2 text-[10px] font-medium flex-wrap">
                <span className="bg-success/15 text-success px-2 py-0.5 rounded shadow-sm ring-1 ring-success/20">{info.ContainersRunning} running</span>
                <span className="bg-destructive/15 text-destructive px-2 py-0.5 rounded shadow-sm ring-1 ring-destructive/20">{info.ContainersStopped} stopped</span>
              </div>
            </CardContent>
          </Card>
          <Card className="bg-gradient-to-br from-card to-card/50 shadow-sm border-muted">
            <CardContent className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-medium text-muted-foreground">Cache & Storage</h3>
                <div className="p-2 bg-purple-500/10 text-purple-500 rounded-md ring-1 ring-purple-500/20"><HardDrive className="size-4" /></div>
              </div>
              <div className="text-3xl font-bold tracking-tighter">{info.Images}</div>
              <p className="text-xs text-muted-foreground mt-2 truncate">Locally cached images</p>
              <div className="mt-3 flex gap-2 text-[10px] text-muted-foreground flex-wrap">
                <span className="bg-muted px-2 py-0.5 rounded shadow-sm truncate max-w-[120px]">{info.DockerRootDir}</span>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {selectedContainerId ? (
        <Tabs defaultValue="logs" className="w-full">
          <div className="flex items-center justify-between mb-4">
            <TabsList className="grid w-full max-w-md grid-cols-2">
              <TabsTrigger value="logs">Logs Explorer</TabsTrigger>
              <TabsTrigger value="metrics">Resource Metrics</TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="metrics" className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <Card className="shadow-sm">
                <CardHeader>
                  <CardTitle>CPU & Memory Utilization</CardTitle>
                  <CardDescription>Live telemetry for {selectedContainer?.name}</CardDescription>
                </CardHeader>
                <CardContent className="h-[300px] w-full pt-0">
                  {chartData.length > 1 ? (
                    <ChartContainer config={cpuRamConfig} className="h-full w-full">
                      <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <defs>
                          <linearGradient id="fillCpu" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="var(--chart-1)" stopOpacity={0.5} />
                            <stop offset="95%" stopColor="var(--chart-1)" stopOpacity={0} />
                          </linearGradient>
                          <linearGradient id="fillRam" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="var(--chart-2)" stopOpacity={0.5} />
                            <stop offset="95%" stopColor="var(--chart-2)" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                        <XAxis dataKey="time" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} interval="preserveStartEnd" />
                        <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} width={40} />
                        <ChartTooltip content={<ChartTooltipContent />} />
                        <Area type="monotone" dataKey="cpu" stroke="var(--chart-1)" fillOpacity={1} fill="url(#fillCpu)" />
                        <Area type="monotone" dataKey="ram" stroke="var(--chart-2)" fillOpacity={1} fill="url(#fillRam)" />
                      </AreaChart>
                    </ChartContainer>
                  ) : (
                    <div className="flex h-full items-center justify-center text-sm text-muted-foreground">Gathering metrics...</div>
                  )}
                </CardContent>
              </Card>

              <Card className="shadow-sm">
                <CardHeader>
                  <CardTitle>Network Activity</CardTitle>
                  <CardDescription>Bandwidth tracking for {selectedContainer?.name}</CardDescription>
                </CardHeader>
                <CardContent className="h-[300px] w-full pt-0">
                  {chartData.length > 1 ? (
                    <ChartContainer config={networkConfig} className="h-full w-full">
                      <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <defs>
                          <linearGradient id="fillRx" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="var(--chart-3)" stopOpacity={0.5} />
                            <stop offset="95%" stopColor="var(--chart-3)" stopOpacity={0} />
                          </linearGradient>
                          <linearGradient id="fillTx" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="var(--chart-4)" stopOpacity={0.5} />
                            <stop offset="95%" stopColor="var(--chart-4)" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                        <XAxis dataKey="time" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} interval="preserveStartEnd" />
                        <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} width={40} />
                        <ChartTooltip content={<ChartTooltipContent />} />
                        <Area type="monotone" dataKey="rx" stroke="var(--chart-3)" fillOpacity={1} fill="url(#fillRx)" />
                        <Area type="monotone" dataKey="tx" stroke="var(--chart-4)" fillOpacity={1} fill="url(#fillTx)" />
                      </AreaChart>
                    </ChartContainer>
                  ) : (
                    <div className="flex h-full items-center justify-center text-sm text-muted-foreground">Gathering metrics...</div>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="logs">
            <Card className="shadow-sm border-muted">
              <CardHeader className="border-b bg-muted/20 pb-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <CardTitle className="flex items-center gap-2"><TerminalSquare className="size-5" /> Container Logs</CardTitle>
                    <CardDescription className="mt-1">Analyze standard output and errors in real-time</CardDescription>
                  </div>
                  
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center space-x-2 bg-card border rounded-md px-3 py-1.5 shadow-sm">
                      <Switch id="live-tail" checked={liveFollow} onCheckedChange={setLiveFollow} />
                      <Label htmlFor="live-tail" className="text-xs font-medium flex items-center cursor-pointer">
                        {liveFollow ? <Play className="size-3 text-success mr-1.5" /> : <Square className="size-3 text-muted-foreground mr-1.5" />}
                        Live Tail
                      </Label>
                    </div>

                    <Select value={logTimeRange} onValueChange={setLogTimeRange} disabled={liveFollow}>
                      <SelectTrigger className="w-[130px] h-9 text-xs shadow-sm">
                        <SelectValue placeholder="Time range" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="15m">Last 15 minutes</SelectItem>
                        <SelectItem value="1h">Last 1 hour</SelectItem>
                        <SelectItem value="24h">Last 24 hours</SelectItem>
                        <SelectItem value="all">All time</SelectItem>
                      </SelectContent>
                    </Select>

                    <div className="relative w-full md:w-64">
                      <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input
                        placeholder="Filter log contents..."
                        className="pl-9 h-9 text-xs shadow-sm"
                        value={logSearch}
                        onChange={(e) => setLogSearch(e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <div className="bg-[#0c0c0e] text-zinc-300 p-4 font-mono text-[13px] overflow-auto h-[600px] relative w-full rounded-b-xl border-t border-[#222]">
                  {logsLoading && !containerLogs && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0c0c0e]/80 backdrop-blur-sm z-10">
                      <div className="size-8 rounded-full border-2 border-primary border-t-transparent animate-spin mb-4" />
                      <span className="text-muted-foreground font-sans text-sm animate-pulse">Initializing log stream...</span>
                    </div>
                  )}
                  {(!logsLoading && !filteredLogs) ? (
                    <div className="flex h-full items-center justify-center text-zinc-600">
                      No logs match the current filters.
                    </div>
                  ) : (
                    <pre className="whitespace-pre-wrap leading-relaxed">
                      {filteredLogs}
                    </pre>
                  )}
                  <div ref={logsEndRef} />
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      ) : (
        <Card className="shadow-sm border-muted">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b bg-muted/20 pb-4">
            <div>
              <CardTitle>Fleet Processes</CardTitle>
              <CardDescription className="mt-1">Comprehensive live metrics for running Docker environments</CardDescription>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search containers..."
                className="pl-9 shadow-sm"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y">
              {filteredContainers.length === 0 ? (
                <div className="py-16 text-center text-muted-foreground">No containers matched your search.</div>
              ) : (
                filteredContainers.map((c: any) => (
                  <div key={c.id} className="flex flex-col xl:flex-row xl:items-center justify-between p-6 gap-6 hover:bg-muted/10 transition-colors">
                    <div className="flex-1 min-w-0 xl:max-w-sm">
                      <div className="flex items-center gap-3">
                        <span className="font-bold truncate text-base">{c.name}</span>
                        <Badge variant={c.state === "running" ? "default" : "secondary"} className="shadow-sm font-semibold text-[10px] uppercase tracking-wider">
                          {c.state}
                        </Badge>
                      </div>
                      <div className="text-xs text-muted-foreground truncate mt-1.5" title={c.image}>
                        {c.image}
                      </div>
                      <div className="mt-4 grid grid-cols-2 gap-y-2 gap-x-4 text-xs">
                        <div><span className="text-muted-foreground">Status:</span> <span className="font-medium">{c.status}</span></div>
                        <div><span className="text-muted-foreground">Mounts:</span> <span className="font-medium">{c.mounts} vol</span></div>
                        <div className="col-span-2 truncate"><span className="text-muted-foreground">ID:</span> <code className="bg-muted px-1.5 py-0.5 rounded text-[10px]">{c.id}</code></div>
                        {c.ports?.length > 0 && (
                          <div className="col-span-2 truncate" title={c.ports.map((p: any) => `${p.PrivatePort}->${p.PublicPort||p.PrivatePort}/${p.Type}`).join(', ')}>
                            <span className="text-muted-foreground">Ports:</span> <span className="font-medium">{c.ports.slice(0,2).map((p: any) => `${p.PrivatePort}->${p.PublicPort||p.PrivatePort}`).join(', ')}{c.ports.length > 2 ? ` +${c.ports.length - 2}` : ''}</span>
                          </div>
                        )}
                      </div>
                      <div className="mt-5">
                        <Button variant="default" size="sm" onClick={() => setSelectedContainerId(c.id)} className="shadow-sm w-full sm:w-auto">
                          <TerminalSquare className="size-4 mr-2" /> Inspect & View Logs
                        </Button>
                      </div>
                    </div>
                    
                    {c.stats ? (
                      <div className="flex items-center gap-4 text-sm flex-wrap xl:flex-nowrap xl:flex-1 justify-end">
                        <div className="w-full sm:w-32 bg-background border rounded-xl p-4 shadow-sm">
                          <div className="flex justify-between items-center mb-3">
                            <span className="text-muted-foreground font-semibold text-[10px] uppercase tracking-wider">CPU</span>
                            <span className="font-bold text-sm text-primary">{c.stats.cpuPercent?.toFixed(1) || "0.0"}%</span>
                          </div>
                          <Progress value={c.stats.cpuPercent || 0} className="h-1.5" />
                          <div className="text-[10px] text-muted-foreground mt-3 font-medium">
                            {c.stats.pids} threads
                          </div>
                        </div>

                        <div className="w-full sm:w-40 bg-background border rounded-xl p-4 shadow-sm">
                          <div className="flex justify-between items-center mb-3">
                            <span className="text-muted-foreground font-semibold text-[10px] uppercase tracking-wider">Memory</span>
                            <span className="font-bold text-sm text-primary">{c.stats.memPercent?.toFixed(1) || "0.0"}%</span>
                          </div>
                          <Progress value={c.stats.memPercent || 0} className="h-1.5" />
                          <div className="text-[10px] text-muted-foreground mt-3 font-medium">
                            {formatBytes(c.stats.memUsage)} / {formatBytes(c.stats.memLimit)}
                          </div>
                        </div>

                        <div className="w-full sm:w-36 bg-background border rounded-xl p-4 shadow-sm">
                          <div className="text-muted-foreground font-semibold text-[10px] uppercase tracking-wider mb-3">Network I/O</div>
                          <div className="space-y-2">
                            <div className="flex justify-between text-xs items-center">
                              <span className="text-muted-foreground">Rx</span>
                              <span className="font-semibold">{formatBytes(c.stats.netRx)}</span>
                            </div>
                            <div className="flex justify-between text-xs items-center">
                              <span className="text-muted-foreground">Tx</span>
                              <span className="font-semibold">{formatBytes(c.stats.netTx)}</span>
                            </div>
                          </div>
                        </div>

                        <div className="w-full sm:w-36 bg-background border rounded-xl p-4 shadow-sm">
                          <div className="text-muted-foreground font-semibold text-[10px] uppercase tracking-wider mb-3">Block I/O</div>
                          <div className="space-y-2">
                            <div className="flex justify-between text-xs items-center">
                              <span className="text-muted-foreground">Read</span>
                              <span className="font-semibold">{formatBytes(c.stats.diskRead)}</span>
                            </div>
                            <div className="flex justify-between text-xs items-center">
                              <span className="text-muted-foreground">Write</span>
                              <span className="font-semibold">{formatBytes(c.stats.diskWrite)}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="text-sm text-muted-foreground italic sm:w-64 sm:text-right bg-muted/30 border p-6 rounded-xl flex items-center justify-center">
                        Metrics unavailable
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
