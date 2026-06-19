import type { Metadata } from "next"
import { Geist, Geist_Mono } from "next/font/google"
import { ThemeProvider } from "next-themes"
import { Toaster } from "@/components/ui/sonner"
import { I18nProvider } from "@/lib/i18n"
import "./globals.css"

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" })
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" })

export const metadata: Metadata = {
  title: "LiveKit Console — Self-hosted realtime infrastructure",
  description:
    "Production-grade admin and operator dashboard for self-hosted LiveKit. Inspect rooms, issue tokens, and monitor your fleet in realtime.",
}

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${geist.variable} ${geistMono.variable} bg-background dark`}>
      <body className="font-sans antialiased min-h-screen">
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} disableTransitionOnChange>
          <I18nProvider>
            {children}
            <Toaster richColors position="top-right" />
          </I18nProvider>
        </ThemeProvider>
<<<<<<< HEAD
=======
        {process.env.NODE_ENV === "production" && <Analytics />}
>>>>>>> 7ff69d0a9c0bde5fa7821cdb1bddc3c251504ee5
      </body>
    </html>
  )
}
