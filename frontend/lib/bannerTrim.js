/**
 * Detects uniform near-black or near-white letterbox/pillarbox padding around a banner image.
 * Returns { x, y, width, height } crop bounds when significant padding (>=10%) is detected, or null.
 */
export function findLetterboxCropBounds(pixels, width, height) {
  if (!pixels || width < 10 || height < 10 || pixels.length < width * height * 4) return null

  const xStep = Math.max(1, Math.floor(width / 40))
  const yStep = Math.max(1, Math.floor(height / 40))

  const isUniformPadColor = (r, g, b) => {
    const maxC = Math.max(r, g, b)
    const minC = Math.min(r, g, b)
    if (maxC <= 28) return 'dark'
    if (minC >= 240) return 'light'
    return null
  }

  const isPadRow = (y) => {
    const idx0 = y * width * 4
    const r0 = pixels[idx0]
    const g0 = pixels[idx0 + 1]
    const b0 = pixels[idx0 + 2]
    const kind = isUniformPadColor(r0, g0, b0)
    if (!kind) return false
    for (let x = 0; x < width; x += xStep) {
      const idx = (y * width + x) * 4
      const r = pixels[idx]
      const g = pixels[idx + 1]
      const b = pixels[idx + 2]
      if (isUniformPadColor(r, g, b) !== kind) return false
      if (Math.abs(r - r0) > 18 || Math.abs(g - g0) > 18 || Math.abs(b - b0) > 18) return false
    }
    return true
  }

  let top = 0
  while (top < height && isPadRow(top)) top += 1
  let bottom = height - 1
  while (bottom > top && isPadRow(bottom)) bottom -= 1

  const cropY = top
  const cropH = bottom - top + 1

  const isPadCol = (x) => {
    const idx0 = (cropY * width + x) * 4
    const r0 = pixels[idx0]
    const g0 = pixels[idx0 + 1]
    const b0 = pixels[idx0 + 2]
    const kind = isUniformPadColor(r0, g0, b0)
    if (!kind) return false
    for (let y = cropY; y <= bottom; y += yStep) {
      const idx = (y * width + x) * 4
      const r = pixels[idx]
      const g = pixels[idx + 1]
      const b = pixels[idx + 2]
      if (isUniformPadColor(r, g, b) !== kind) return false
      if (Math.abs(r - r0) > 18 || Math.abs(g - g0) > 18 || Math.abs(b - b0) > 18) return false
    }
    return true
  }

  let left = 0
  while (left < width && isPadCol(left)) left += 1
  let right = width - 1
  while (right > left && isPadCol(right)) right -= 1

  const cropX = left
  const cropW = right - left + 1

  const trimmedVertical = top + (height - 1 - bottom) >= height * 0.1
  const trimmedHorizontal = left + (width - 1 - right) >= width * 0.1

  if (!trimmedVertical && !trimmedHorizontal) return null
  if (cropW < width * 0.25 || cropH < height * 0.2) return null

  return { x: cropX, y: cropY, width: cropW, height: cropH }
}

/**
 * Crops solid letterbox bars from a loaded same-origin HTMLImageElement, returning a JPEG data URL or null.
 */
export function trimImageElementLetterbox(img) {
  if (!img || !img.naturalWidth || !img.naturalHeight) return null
  if (img.naturalWidth < 120 || img.naturalHeight < 60) return null
  try {
    const sampleW = Math.min(240, img.naturalWidth)
    const sampleH = Math.max(20, Math.round((sampleW * img.naturalHeight) / img.naturalWidth))
    const sampleCanvas = document.createElement('canvas')
    sampleCanvas.width = sampleW
    sampleCanvas.height = sampleH
    const sctx = sampleCanvas.getContext('2d')
    if (!sctx) return null
    sctx.drawImage(img, 0, 0, sampleW, sampleH)
    const { data } = sctx.getImageData(0, 0, sampleW, sampleH)
    const bounds = findLetterboxCropBounds(data, sampleW, sampleH)
    if (!bounds) return null

    const sx = Math.max(0, Math.floor((bounds.x / sampleW) * img.naturalWidth))
    const sy = Math.max(0, Math.floor((bounds.y / sampleH) * img.naturalHeight))
    const sw = Math.min(img.naturalWidth - sx, Math.ceil((bounds.width / sampleW) * img.naturalWidth))
    const sh = Math.min(img.naturalHeight - sy, Math.ceil((bounds.height / sampleH) * img.naturalHeight))
    if (sw < 100 || sh < 40) return null

    const outCanvas = document.createElement('canvas')
    outCanvas.width = sw
    outCanvas.height = sh
    const octx = outCanvas.getContext('2d')
    if (!octx) return null
    octx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh)
    return outCanvas.toDataURL('image/jpeg', 0.92)
  } catch {
    return null
  }
}

/**
 * Strips solid black/white letterbox padding from an uploaded banner File before uploading.
 * Falls back to the original File if no padding exists or cropping fails.
 */
export function trimBannerFile(file) {
  if (!file || !file.type?.startsWith('image/')) return Promise.resolve(file)
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      try {
        const sampleW = Math.min(240, img.naturalWidth || img.width)
        const sampleH = Math.max(20, Math.round((sampleW * (img.naturalHeight || img.height)) / (img.naturalWidth || img.width)))
        const sampleCanvas = document.createElement('canvas')
        sampleCanvas.width = sampleW
        sampleCanvas.height = sampleH
        const sctx = sampleCanvas.getContext('2d')
        if (!sctx) return resolve(file)
        sctx.drawImage(img, 0, 0, sampleW, sampleH)
        const { data } = sctx.getImageData(0, 0, sampleW, sampleH)
        const bounds = findLetterboxCropBounds(data, sampleW, sampleH)
        if (!bounds) return resolve(file)

        const nw = img.naturalWidth || img.width
        const nh = img.naturalHeight || img.height
        const sx = Math.max(0, Math.floor((bounds.x / sampleW) * nw))
        const sy = Math.max(0, Math.floor((bounds.y / sampleH) * nh))
        const sw = Math.min(nw - sx, Math.ceil((bounds.width / sampleW) * nw))
        const sh = Math.min(nh - sy, Math.ceil((bounds.height / sampleH) * nh))
        if (sw < 100 || sh < 40) return resolve(file)

        const outCanvas = document.createElement('canvas')
        outCanvas.width = sw
        outCanvas.height = sh
        const octx = outCanvas.getContext('2d')
        if (!octx) return resolve(file)
        octx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh)
        outCanvas.toBlob(
          (blob) => {
            if (!blob) return resolve(file)
            resolve(new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' }))
          },
          'image/jpeg',
          0.92
        )
      } catch {
        resolve(file)
      }
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      resolve(file)
    }
    img.src = objectUrl
  })
}
