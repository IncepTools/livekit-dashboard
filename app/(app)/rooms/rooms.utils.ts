import type { Participant } from "@/lib/mock-data";

export function formatKbps(kbps: number): string {
  if (!Number.isFinite(kbps) || kbps <= 0) return "0 kbps";
  if (kbps >= 1000) return `${(kbps / 1000).toFixed(1)} Mbps`;
  return `${Math.round(kbps)} kbps`;
}

export const initials = (n: string): string =>
  n
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

export const qualityVariant = (q: Participant["quality"]) =>
  q === "excellent" ? "live" : q === "good" ? "info" : "ending";
