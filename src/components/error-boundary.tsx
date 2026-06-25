"use client"

import { Component } from "react"
import { useI18n } from "@/lib/i18n"

type ErrorLabels = {
  title: string
  description: string
  reload: string
}

interface Props {
  children: React.ReactNode
}

type InnerProps = Props & {
  labels: ErrorLabels
}

interface State {
  hasError: boolean
}

class ErrorBoundaryInner extends Component<InnerProps, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  render() {
    if (this.state.hasError) {
      const { labels } = this.props

      return (
        <div className="flex items-center justify-center h-full p-8">
          <div className="rounded-2xl bg-card ring-1 ring-border p-8 max-w-md text-center space-y-3">
            <h2 className="text-lg font-semibold">{labels.title}</h2>
            <p className="text-sm text-muted-foreground">{labels.description}</p>
            <button
              className="text-sm text-primary hover:underline"
              onClick={() => { this.setState({ hasError: false }); window.location.reload() }}
            >
              {labels.reload}
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

export function ErrorBoundary({ children }: Props) {
  const { t } = useI18n()

  return (
    <ErrorBoundaryInner
      labels={{
        title: t("errorBoundary.title"),
        description: t("errorBoundary.description"),
        reload: t("errorBoundary.reload"),
      }}
    >
      {children}
    </ErrorBoundaryInner>
  )
}
