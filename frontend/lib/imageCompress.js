/**
 * Client-side image compression utility.
 * Compresses any image file to fit under a target size (default 700KB)
 * using the Canvas API. Works entirely in the browser — no server needed.
 * 
 * Strategy:
 * 1. Resize to maxWidth if the image is too wide
 * 2. Start with quality 0.85, then iteratively reduce quality until
 *    the output is under the target size
 * 3. If still too large after quality = 0.1, reduce dimensions further
 * 4. Returns a Blob (not a data URL) for efficient FormData upload
 */

/**
 * Compress an image File to under targetSizeKB.
 * @param {File} file - The image file to compress
 * @param {Object} options
 * @param {number} options.maxSizeKB - Max output size in KB (default: 300; keeps news photos light for readers on mobile data)
 * @param {number} options.maxWidth - Max output width in px (default: 1200)
 * @param {number} options.maxHeight - Max output height in px (default: 1200)
 * @returns {Promise<{blob: Blob, dataUrl: string, originalSize: number, compressedSize: number}>}
 */
/**
 * Shared canvas JPEG compression engine: reduces quality and shrinks dimensions
 * until `blob.size <= maxSizeKB * 1024`.
 */
const compressCanvasToTarget = (initialCanvas, maxSizeKB, originalSize = 0) => {
  return new Promise((resolve, reject) => {
    const targetBytes = maxSizeKB * 1024
    const qualities = [0.82, 0.75, 0.65, 0.55, 0.45, 0.35, 0.25, 0.15, 0.1]

    const blobToResult = (blob) => {
      const reader = new FileReader()
      reader.onload = (e) => {
        resolve({
          blob,
          dataUrl: e.target.result,
          originalSize: originalSize || blob.size,
          compressedSize: blob.size,
          wasCompressed: true,
        })
      }
      reader.onerror = () => reject(new Error('Failed to read compressed blob'))
      reader.readAsDataURL(blob)
    }

    const tryCompress = (qualityIdx, currentCanvas, currentWidth, currentHeight) => {
      if (qualityIdx >= qualities.length) {
        if (currentWidth > 200) {
          const newW = Math.round(currentWidth * 0.6)
          const newH = Math.round(currentHeight * 0.6)
          const smallerCanvas = document.createElement('canvas')
          smallerCanvas.width = newW
          smallerCanvas.height = newH
          const smallerCtx = smallerCanvas.getContext('2d')
          smallerCtx.drawImage(currentCanvas, 0, 0, newW, newH)
          tryCompress(0, smallerCanvas, newW, newH)
        } else {
          currentCanvas.toBlob(
            (blob) => {
              if (!blob) return reject(new Error('Compression failed'))
              blobToResult(blob)
            },
            'image/jpeg',
            0.1
          )
        }
        return
      }

      currentCanvas.toBlob(
        (blob) => {
          if (!blob) return reject(new Error('Compression failed'))
          if (blob.size <= targetBytes) {
            blobToResult(blob)
          } else {
            tryCompress(qualityIdx + 1, currentCanvas, currentWidth, currentHeight)
          }
        },
        'image/jpeg',
        qualities[qualityIdx]
      )
    }

    tryCompress(0, initialCanvas, initialCanvas.width, initialCanvas.height)
  })
}

export const compressImageFile = (file, options = {}) => {
  const { maxSizeKB = 300, maxWidth = 1200, maxHeight = 1200 } = options

  return new Promise((resolve, reject) => {
    // If file is already small enough and is JPEG/WebP, return as-is
    if (file.size <= maxSizeKB * 1024 && (file.type === 'image/jpeg' || file.type === 'image/webp')) {
      const reader = new FileReader()
      reader.onload = (e) => {
        resolve({
          blob: file,
          dataUrl: e.target.result,
          originalSize: file.size,
          compressedSize: file.size,
          wasCompressed: false
        })
      }
      reader.onerror = () => reject(new Error('Failed to read file'))
      reader.readAsDataURL(file)
      return
    }

    const url = URL.createObjectURL(file)
    const img = new Image()

    img.onload = () => {
      URL.revokeObjectURL(url)

      try {
        const canvas = document.createElement('canvas')
        let width = img.width
        let height = img.height

        // Scale down if too large
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width)
          width = maxWidth
        }
        if (height > maxHeight) {
          width = Math.round((width * maxHeight) / height)
          height = maxHeight
        }

        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0, width, height)

        compressCanvasToTarget(canvas, maxSizeKB, file.size).then(resolve, reject)
      } catch (err) {
        reject(new Error('Compression error: ' + err.message))
      }
    }

    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Failed to load image for compression'))
    }

    img.src = url
  })
}

/**
 * Legacy-compatible compressImage function.
 * Returns a data URL string (used by ReporterDashboard's existing code).
 * @param {File} file
 * @param {number} maxSizeKB
 * @param {number} maxWidth
 * @returns {Promise<string>} data URL
 */
export const compressImage = async (file, maxSizeKB = 300, maxWidth = 1200) => {
  const result = await compressImageFile(file, { maxSizeKB, maxWidth })
  return result.dataUrl
}

export const PROFILE_IMAGE_MAX_UPLOAD_MB = 5
export const PROFILE_IMAGE_MAX_UPLOAD_BYTES = PROFILE_IMAGE_MAX_UPLOAD_MB * 1024 * 1024
export const PROFILE_IMAGE_MAX_OUTPUT_KB = 200

/**
 * Checks whether a persisted profileImage URL is empty (removed), an internal
 * uploaded file path (`/api/file/<id>`), or a safe HTTPS URL.
 */
export function isAllowedProfileImageUrl(value) {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  if (!trimmed) return true
  if (trimmed.length > 500) return false
  if (/^\/api\/file\/[A-Za-z0-9_-]+$/.test(trimmed)) return true
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:'
  } catch {
    return false
  }
}

/**
 * Validates a selected profile picture File before compression/upload.
 * Supports at least 2MB+ photos (up to 5MB) and ensures only image files are accepted.
 */
export function validateProfileImageFile(file) {
  if (!file || typeof file.size !== 'number') {
    return { valid: false, error: 'Please select an image file.' }
  }
  const type = String(file.type || '').toLowerCase()
  if (type && !type.startsWith('image/')) {
    return { valid: false, error: 'Only image files (JPG, PNG, WebP) are allowed.' }
  }
  if (file.size > PROFILE_IMAGE_MAX_UPLOAD_BYTES) {
    return {
      valid: false,
      error: `Image is too large (${formatFileSize(file.size)}). Max upload size is ${PROFILE_IMAGE_MAX_UPLOAD_MB}MB (min 2MB+ supported).`,
    }
  }
  return { valid: true, error: null }
}

/**
 * Computes clamped display & source-pixel crop geometry for a 1:1 square/circular crop frame.
 */
export function computeProfileCropRect({
  naturalWidth,
  naturalHeight,
  frameSize = 240,
  zoom = 1,
  offsetX = 0,
  offsetY = 0,
}) {
  const safeW = Math.max(1, Number(naturalWidth) || 1)
  const safeH = Math.max(1, Number(naturalHeight) || 1)
  const safeFrame = Math.max(1, Number(frameSize) || 240)
  const safeZoom = Math.max(1, Math.min(4, Number(zoom) || 1))

  const baseScale = Math.max(safeFrame / safeW, safeFrame / safeH)
  const scale = baseScale * safeZoom
  const dispW = safeW * scale
  const dispH = safeH * scale

  const maxOffsetX = Math.max(0, (dispW - safeFrame) / 2)
  const maxOffsetY = Math.max(0, (dispH - safeFrame) / 2)
  const clampedX = Math.max(-maxOffsetX, Math.min(maxOffsetX, Number(offsetX) || 0))
  const clampedY = Math.max(-maxOffsetY, Math.min(maxOffsetY, Number(offsetY) || 0))

  const imgLeft = (safeFrame - dispW) / 2 + clampedX
  const imgTop = (safeFrame - dispH) / 2 + clampedY

  const sx = Math.max(0, -imgLeft / scale)
  const sy = Math.max(0, -imgTop / scale)
  const sw = Math.min(safeW - sx, safeFrame / scale)
  const sh = Math.min(safeH - sy, safeFrame / scale)

  return { sx, sy, sw, sh, dispW, dispH, imgLeft, imgTop, clampedX, clampedY, maxOffsetX, maxOffsetY }
}

/**
 * Crops the user-selected square region (face area) from an image File and compresses it
 * under `PROFILE_IMAGE_MAX_OUTPUT_KB` (200KB).
 */
export async function cropAndCompressProfileImage(file, cropParams = {}) {
  const check = validateProfileImageFile(file)
  if (!check.valid) throw new Error(check.error)

  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Failed to load image for cropping'))
      el.src = url
    })

    const rect = computeProfileCropRect({
      naturalWidth: img.naturalWidth || img.width,
      naturalHeight: img.naturalHeight || img.height,
      frameSize: cropParams.frameSize || 240,
      zoom: cropParams.zoom || 1,
      offsetX: cropParams.offsetX || 0,
      offsetY: cropParams.offsetY || 0,
    })

    const outputSize = Math.min(600, Math.max(200, Math.round(Math.min(rect.sw, rect.sh))))
    const canvas = document.createElement('canvas')
    canvas.width = outputSize
    canvas.height = outputSize
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, outputSize, outputSize)
    ctx.drawImage(img, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, outputSize, outputSize)

    const result = await compressCanvasToTarget(canvas, PROFILE_IMAGE_MAX_OUTPUT_KB, file.size)
    if (result.compressedSize > PROFILE_IMAGE_MAX_OUTPUT_KB * 1024) {
      throw new Error(`Could not compress image under ${PROFILE_IMAGE_MAX_OUTPUT_KB}KB. Please try a smaller photo.`)
    }
    return result
  } finally {
    URL.revokeObjectURL(url)
  }
}

/**
 * Compresses a reporter/user profile picture to strictly fit under 200KB.
 */
export async function compressProfileImage(file) {
  const check = validateProfileImageFile(file)
  if (!check.valid) throw new Error(check.error)

  const result = await compressImageFile(file, {
    maxSizeKB: PROFILE_IMAGE_MAX_OUTPUT_KB,
    maxWidth: 600,
    maxHeight: 600,
  })
  if (result.compressedSize > PROFILE_IMAGE_MAX_OUTPUT_KB * 1024) {
    throw new Error(`Could not compress image under ${PROFILE_IMAGE_MAX_OUTPUT_KB}KB. Please try a smaller photo.`)
  }
  return result
}

/**
 * Helper: get a human-readable file size string
 */
export const formatFileSize = (bytes) => {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}
