import { Skeleton } from "@/components/ui/skeleton"
import { TableCell, TableRow } from "@/components/ui/table"

/**
 * Skeleton rows for a loading table — far more polished than a "Loading…"
 * line. Render inside <TableBody> while data is fetching.
 */
export function TableSkeletonRows({ rows = 6, cols }: { rows?: number; cols: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, r) => (
        <TableRow key={r} className="border-border hover:bg-transparent">
          {Array.from({ length: cols }).map((_, c) => (
            <TableCell key={c} className="py-3">
              <Skeleton className="h-4" style={{ width: `${[70, 45, 55, 60, 40, 50, 35][c % 7]}%` }} />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  )
}
