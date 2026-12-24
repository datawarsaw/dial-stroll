export const count = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString('en')} ${n === 1 ? one : many}`
export const km = (value: number): string =>
  value < 1 ? `${Math.round(value * 1000)} m` : value < 100 ? `${value.toFixed(1)} km` : `${Math.round(value).toLocaleString('en')} km`
export const percent = (value: number): string => `${Math.round(value * 100)}%`

export function download(name: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Only web addresses become links. Anything else in the source column is shown as text. */
export function webAddress(value: string): string | null {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
  } catch { return null }
}
