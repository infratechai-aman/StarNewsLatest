import { getFreshToken } from '@/lib/api'
import { compressImageFile } from '@/lib/imageCompress'

// Compress an image File in the browser and upload it; resolves to its public URL.
export async function uploadImageFile(file) {
  if (!file || !file.type?.startsWith('image/')) throw new Error('Please choose an image file')
  let blob = file
  try {
    if (file.size > 300 * 1024 && !/gif$/i.test(file.type)) {
      blob = (await compressImageFile(file, { maxSizeKB: 300 })).blob
    }
  } catch { /* upload the original if compression fails */ }
  const form = new FormData()
  form.append('file', blob, file.name || 'image.jpg')
  const token = (await getFreshToken().catch(() => null)) || (typeof window !== 'undefined' ? localStorage.getItem('token') : null)
  const res = await fetch('/api/upload', { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: form })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.url) throw new Error(data.error || `Upload failed (${res.status})`)
  return data.url
}
