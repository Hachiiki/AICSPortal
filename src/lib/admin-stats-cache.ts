import { revalidateTag } from 'next/cache'

export const ADMIN_STATS_TAG = 'admin-school-stats'

export function invalidateAdminStats() {
  if (process.env.TRUST_CADDY_PROXY === '1') return
  try {
    revalidateTag(ADMIN_STATS_TAG, { expire: 0 })
  } catch {
    // The write has already landed. Keep its outcome intact and let the cache revalidate.
    if (process.env.NODE_ENV === 'production') console.error('Admin dashboard cache invalidation failed.')
  }
}
