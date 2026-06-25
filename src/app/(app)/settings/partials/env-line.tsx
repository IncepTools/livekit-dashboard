export function EnvLine({ name, value }: { name: string; value: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-muted-foreground">{name}</span>
      <span className="text-muted-foreground">=</span>
      <span className="truncate">{value}</span>
    </div>
  )
}
