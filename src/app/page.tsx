import { cookies } from 'next/headers'
import PortalClient from '@/components/auth/PortalClient'
import { SESSION_COOKIE } from '@/lib/session'

export default async function HomePage() {
  return <PortalClient hasSessionCookie={(await cookies()).has(SESSION_COOKIE)} />
}
