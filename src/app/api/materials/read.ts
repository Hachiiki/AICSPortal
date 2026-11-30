import { professorOwnership, type AuthzActor } from '@/lib/authz'
import { materialFormat } from '@/lib/aics/material-files'
import type { MongoMaterial } from '@/lib/mongodb/types'
import { safeHttpUrl } from './cloudinary'

export function materialSubjectScope(actor: AuthzActor) {
  const { branch, academicYear, semester, role, username } = actor
  return {
    branch, academicYear, semester,
    ...(role === 'student' ? { studentUsername: username } : professorOwnership(username)),
  }
}

export function materialFormatFromRecord(material: MongoMaterial, url: URL) {
  return materialFormat(material.format) ?? materialFormat(/\.([a-z0-9]+)$/i.exec(url.pathname)?.[1])
}

// Fetch only upload delivery URLs belonging to the portal. Verified historical
// uploads can still use their original account after a storage migration.
export function materialDeliveryUrl(material: MongoMaterial) {
  const cloud = (material.assetId && material.assetCloud) || process.env.CLOUDINARY_CLOUD_NAME?.trim()
  const url = safeHttpUrl(material.url)
  if (!cloud || !/^[\w-]+$/.test(cloud) || !url ||
      url.origin !== 'https://res.cloudinary.com' || url.search || url.hash ||
      !(url.pathname.startsWith(`/${cloud}/image/upload/`) || url.pathname.startsWith(`/${cloud}/raw/upload/`))) return null
  return url
}
