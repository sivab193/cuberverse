"use client"

import { useState, type ReactNode } from "react"
import Image from "next/image"

export interface WcaAvatarProps {
  /** Missing for a person without a photo. */
  src: string | undefined
  alt: string
  size: number
  className: string
  /** Shown when there is no photo or it can't load, e.g. offline. */
  fallback: ReactNode
}

export function WcaAvatar({ src, alt, size, className, fallback }: WcaAvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  if (!src || src === failedSrc) return fallback
  return (
    <Image
      src={src}
      alt={alt}
      width={size}
      height={size}
      unoptimized
      onError={() => setFailedSrc(src)}
      className={className}
    />
  )
}
