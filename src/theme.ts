/** Every colour of the app and its map. The page takes them as CSS variables, the map as plain values. */
export interface Look {
  /** Text and dark surfaces, the data, and the one brand that is highlighted. */
  ink: string; steel: string; focus: string
  soft: string; line: string; wash: string; edge: string; faint: string
  sea: string; land: string; coast: string; border: string
  road: string; casing: string; building: string; green: string; place: string
}

export const LOOK: Look = {
  ink: '#14224a', steel: '#2446c8', focus: '#cf2a1c', soft: '#55628a', line: '#cfd7e6', wash: '#eef2f9', edge: '#8391b3', faint: '#c3ccdf',
  sea: '#bccde4', land: '#f0f2f5', coast: '#93a7c6', border: '#b7c2d3', road: '#ffffff', casing: '#d5dce7', building: '#dfe4ec', green: '#d9e6d8', place: '#3b4a73',
}

export function applyLook(): void {
  for (const [key, value] of Object.entries(LOOK)) document.documentElement.style.setProperty(`--${key}`, value)
}
