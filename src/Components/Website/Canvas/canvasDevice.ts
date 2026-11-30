import { useSyncExternalStore } from 'react'

// SMN-102: the device the editor shows, shared by the canvas width buttons and the Style part's device tabs, so
// choosing one shows the other (plan SPEC-015). The canvas calls it phone, the style mobile.
export type iCanvasDevice = 'desktop' | 'tablet' | 'mobile'

let current: iCanvasDevice = 'desktop'
const listeners = new Set<() => void>()

export const setCanvasDevice = (device: iCanvasDevice) => {
  if (device === current) return
  current = device
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const useCanvasDevice = () => useSyncExternalStore(subscribe, () => current)
