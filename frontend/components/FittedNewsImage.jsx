'use client'

import Image from 'next/image'

const defaultFallback = (e) => {
  if (!e.currentTarget.src.endsWith('/placeholder-news.svg')) {
    e.currentTarget.src = '/placeholder-news.svg'
    e.currentTarget.srcset = ''
  }
}

/**
 * Fits any article image cleanly inside its placeholder without trimming or cropping:
 * large images scale down to fit inside the bounds, smaller images expand to meet
 * the container edge while preserving aspect ratio, and any surrounding space is
 * filled with a soft blurred copy of the same picture.
 */
export default function FittedNewsImage({
  src,
  alt = '',
  sizes = '(max-width: 768px) 100vw, 33vw',
  priority = false,
  unoptimized = false,
  referrerPolicy,
  onError = defaultFallback,
  className = '',
  backdropClassName = '',
}) {
  const safeSrc = src || '/placeholder-news.svg'
  return (
    <>
      <Image
        src={safeSrc}
        alt=""
        aria-hidden="true"
        fill
        sizes={sizes}
        unoptimized={unoptimized}
        referrerPolicy={referrerPolicy}
        className={`object-cover scale-110 blur-xl opacity-60 brightness-75 pointer-events-none ${backdropClassName}`}
        onError={onError}
      />
      <Image
        src={safeSrc}
        alt={alt}
        fill
        sizes={sizes}
        priority={priority}
        unoptimized={unoptimized}
        referrerPolicy={referrerPolicy}
        className={`object-contain w-full h-full z-[1] ${className}`}
        onError={onError}
      />
    </>
  )
}
