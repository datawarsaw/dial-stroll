import { colocation } from './colocation.ts'

/** Thousands of deals take a second or two, so they run beside the page and not in it. */
self.onmessage = ({ data }: MessageEvent<{ places: Parameters<typeof colocation>[0]; ask: Parameters<typeof colocation>[1] }>) => {
  self.postMessage(colocation(data.places, data.ask))
}
