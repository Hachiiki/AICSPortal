'use client'

import dynamic from 'next/dynamic'
import { ConsentGate } from './ConsentGate'

const Analytics = dynamic(() => import('@vercel/analytics/next').then((module) => module.Analytics), { ssr: false })
const SpeedInsights = dynamic(() => import('@vercel/speed-insights/next').then((module) => module.SpeedInsights), { ssr: false })

function allowTelemetry(url: string) {
  try {
    const { pathname, search, hash } = new URL(url, window.location.origin)
    return !search && !hash && (pathname === '/' || pathname.startsWith('/legal/'))
  } catch {
    return false
  }
}

export function PortalTelemetry() {
  return (
    <ConsentGate>
      <Analytics beforeSend={(event) => allowTelemetry(event.url) ? event : null} />
      <SpeedInsights beforeSend={(event) => allowTelemetry(event.url) ? event : null} />
    </ConsentGate>
  )
}
