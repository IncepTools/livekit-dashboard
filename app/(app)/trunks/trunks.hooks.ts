"use client"

import { useState } from "react"

export function useSubmit() {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  return { open, setOpen, busy, setBusy }
}
