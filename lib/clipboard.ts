/**
 * Copy text, falling back to the older selection-based copy where the async
 * clipboard is missing or refused (Android WebView, plain-HTTP pages).
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const area = document.createElement("textarea")
    area.value = text
    area.readOnly = true
    area.style.position = "fixed"
    area.style.opacity = "0"
    // Inside an open dialog, focus is trapped, so the textarea must live there too.
    const host = document.querySelector('[role="dialog"]') ?? document.body
    host.appendChild(area)
    area.select()
    try {
      return document.execCommand("copy")
    } catch {
      return false
    } finally {
      area.remove()
    }
  }
}
