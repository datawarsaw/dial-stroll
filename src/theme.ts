/** Every colour of the app and its map. The page takes them as CSS variables, the map as plain values. */
export interface Look {
  name: string
  /** Text and dark surfaces, the data, and the one brand that is highlighted. */
  ink: string; steel: string; focus: string
  soft: string; line: string; wash: string; edge: string; faint: string
  sea: string; land: string; coast: string; border: string
  road: string; casing: string; building: string; green: string; place: string
}

export const LOOKS: Record<string, Look> = {
  enamel: {
    name: 'Enamel', ink: '#14224a', steel: '#2446c8', focus: '#cf2a1c', soft: '#55628a', line: '#cfd7e6', wash: '#eef2f9', edge: '#8391b3', faint: '#c3ccdf',
    sea: '#bccde4', land: '#f0f2f5', coast: '#93a7c6', border: '#b7c2d3', road: '#ffffff', casing: '#d5dce7', building: '#dfe4ec', green: '#d9e6d8', place: '#3b4a73',
  },
  salmon: {
    name: 'Salmon', ink: '#2b2a33', steel: '#24506b', focus: '#b3261e', soft: '#665f66', line: '#e2d2ca', wash: '#fbf1ec', edge: '#9c8a86', faint: '#dccbc3',
    sea: '#efc3ae', land: '#fdf8f5', coast: '#d19c84', border: '#dcc3b7', road: '#ffffff', casing: '#ead9d0', building: '#f0e2da', green: '#e6e8d6', place: '#5a4a48',
  },
  racing: {
    name: 'Racing green', ink: '#0f3229', steel: '#17705a', focus: '#c4461d', soft: '#4f675f', line: '#cbd9d3', wash: '#edf4f1', edge: '#7f978e', faint: '#c2d2cb',
    sea: '#b4cfc8', land: '#f3f5f1', coast: '#8bada3', border: '#b9c8c0', road: '#ffffff', casing: '#d6dfd9', building: '#e0e7e1', green: '#d3e5cf', place: '#36534a',
  },
}

export const LOOK: Look = LOOKS[new URLSearchParams(globalThis.location?.search ?? '').get('look') ?? ''] ?? LOOKS.enamel

export function applyLook(): void {
  for (const [key, value] of Object.entries(LOOK)) if (value.startsWith('#')) document.documentElement.style.setProperty(`--${key}`, value)
}
