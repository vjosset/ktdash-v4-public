// lib/trackEvent.ts

declare global {
  interface Window {
    gtag: (...args: any[]) => void
  }
}

export async function trackEvent(
  t: string = '',
  a: string = '',
  l: string = '',
  v1: string = '',
  v2: string = '',
  v3: string = '',
  r?: string
) {
  // Automated browsers (Puppeteer, Playwright, Selenium) set navigator.webdriver,
  // often while spoofing a normal browser user-agent that the server filter can't catch.
  if (navigator.webdriver) return

  const isPWA =
    window.matchMedia('(display-mode: standalone)').matches ||
    ('standalone' in navigator && (navigator as any).standalone === true)
  try {
    const body = {
      t,
      a,
      l,
      v1,
      v2,
      v3,
      u: window.location.href,
      s: isPWA ? 'pwa' : 'web',
      r: r ?? document.referrer,
    }

    await fetch('/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch (err) {
    console.error('trackEvent() failed:', err)
  }
}
