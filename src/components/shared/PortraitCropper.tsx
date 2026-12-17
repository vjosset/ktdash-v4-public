'use client'

import { PORTRAIT_SIZE } from '@/lib/config/game_config'
import { useCallback, useEffect, useRef, useState } from 'react'
import Cropper, { Area } from 'react-easy-crop'

const ASPECT_RATIO = PORTRAIT_SIZE.width / PORTRAIT_SIZE.height // 3:2

// Max raw file size accepted from the picker. The image is downscaled client-side
// before upload, so this only guards against absurd files, not upload size.
export const MAX_PORTRAIT_SOURCE_BYTES = 40 * 1024 * 1024 // 40MB

// Longest edge of the working image shown in the cropper. Full-res phone photos
// (50-200MP) can fail to decode/render on mobile browsers, so we shrink them first.
const MAX_WORKING_EDGE = 2048

// Longest edge of the cropped image sent to the server (server resizes to PORTRAIT_SIZE).
const MAX_OUTPUT_WIDTH = PORTRAIT_SIZE.width * 2

const UNREADABLE_IMAGE_ERROR = 'Couldn\'t read this image. Please try a JPEG or PNG photo.'

type DecodedImage = { source: CanvasImageSource; width: number; height: number; release: () => void }

async function decodeImage(file: Blob): Promise<DecodedImage> {
  // Prefer createImageBitmap (honors EXIF orientation by default, decodes off the main thread)
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file)
      return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() }
    } catch {
      // Fall through to <img> decoding
    }
  }

  const url = URL.createObjectURL(file)
  try {
    const img = await loadImage(url)
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, release: () => URL.revokeObjectURL(url) }
  } catch (err) {
    URL.revokeObjectURL(url)
    throw err
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.addEventListener('load', () => resolve(img))
    img.addEventListener('error', () => reject(new Error(UNREADABLE_IMAGE_ERROR)))
    img.src = src
  })
}

function canvasToBlob(canvas: HTMLCanvasElement, quality = 0.9): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('Could not process image. Please try a smaller photo.'))
    }, 'image/jpeg', quality)
  })
}

/**
 * Decode a user-selected file and downscale it to a size mobile browsers can comfortably
 * render and crop. Returns a JPEG blob.
 */
export async function prepareImageForCropping(file: File): Promise<Blob> {
  let decoded: DecodedImage
  try {
    decoded = await decodeImage(file)
  } catch {
    throw new Error(UNREADABLE_IMAGE_ERROR)
  }

  try {
    if (!decoded.width || !decoded.height) throw new Error(UNREADABLE_IMAGE_ERROR)

    const scale = Math.min(1, MAX_WORKING_EDGE / Math.max(decoded.width, decoded.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(decoded.width * scale)
    canvas.height = Math.round(decoded.height * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Could not process image.')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(decoded.source, 0, 0, canvas.width, canvas.height)

    const blob = await canvasToBlob(canvas, 0.92)
    // Release canvas memory early (helps on memory-constrained phones)
    canvas.width = 0
    canvas.height = 0
    return blob
  } finally {
    decoded.release()
  }
}

/**
 * Crop the working image and return a JPEG no larger than MAX_OUTPUT_WIDTH wide.
 */
export async function getCroppedBlob(imageSrc: string, pixelCrop: Area): Promise<Blob> {
  const image = await loadImage(imageSrc)

  const scale = Math.min(1, MAX_OUTPUT_WIDTH / pixelCrop.width)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(pixelCrop.width * scale))
  canvas.height = Math.max(1, Math.round(pixelCrop.height * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not process image.')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(
    image,
    pixelCrop.x,
    pixelCrop.y,
    pixelCrop.width,
    pixelCrop.height,
    0,
    0,
    canvas.width,
    canvas.height,
  )

  return canvasToBlob(canvas)
}

/**
 * Manages the working image for the portrait cropper: validates and downscales the selected
 * file, and revokes object URLs when the image changes or the component unmounts.
 */
export function usePortraitImage() {
  const [imageSrc, setImageSrc] = useState<string | null>(null)
  const [isPreparing, setIsPreparing] = useState(false)
  const currentUrl = useRef<string | null>(null)
  const requestId = useRef(0)

  const replaceUrl = useCallback((url: string | null) => {
    if (currentUrl.current) URL.revokeObjectURL(currentUrl.current)
    currentUrl.current = url
    setImageSrc(url)
  }, [])

  const clear = useCallback(() => {
    requestId.current++
    setIsPreparing(false)
    replaceUrl(null)
  }, [replaceUrl])

  /** Returns an error message, or null on success. */
  const selectFile = useCallback(async (file: File | null | undefined): Promise<string | null> => {
    if (!file) return null
    if (file.size === 0) {
      // Android browsers copy picked files into their cache; when that fails (e.g. device low on storage)
      // the page receives an empty file
      return 'The image could not be read from your device. Try freeing up storage or clearing your browser cache, then select it again.'
    }
    if (file.size > MAX_PORTRAIT_SOURCE_BYTES) {
      return `File too large. Max size is ${MAX_PORTRAIT_SOURCE_BYTES / 1024 / 1024}MB.`
    }

    const thisRequest = ++requestId.current
    setIsPreparing(true)
    try {
      const blob = await prepareImageForCropping(file)
      if (thisRequest !== requestId.current) return null // superseded or cleared
      replaceUrl(URL.createObjectURL(blob))
      return null
    } catch (err: any) {
      if (thisRequest !== requestId.current) return null
      return err?.message || UNREADABLE_IMAGE_ERROR
    } finally {
      if (thisRequest === requestId.current) setIsPreparing(false)
    }
  }, [replaceUrl])

  useEffect(() => () => {
    if (currentUrl.current) URL.revokeObjectURL(currentUrl.current)
  }, [])

  return { imageSrc, isPreparing, selectFile, clear }
}

interface PortraitCropperProps {
  imageSrc: string
  onCropComplete: (pixels: Area) => void
}

export default function PortraitCropper({ imageSrc, onCropComplete }: PortraitCropperProps) {
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)

  const handleCropComplete = useCallback((_: Area, pixels: Area) => {
    onCropComplete(pixels)
  }, [onCropComplete])

  return (
    <div className="flex flex-col gap-3">
      <div className="relative w-full" style={{ height: 300 }}>
        <Cropper
          image={imageSrc}
          crop={crop}
          zoom={zoom}
          aspect={ASPECT_RATIO}
          onCropChange={setCrop}
          onZoomChange={setZoom}
          onCropComplete={handleCropComplete}
        />
      </div>

      <div className="flex items-center gap-3 px-1">
        <span className="text-xs text-muted whitespace-nowrap">Zoom</span>
        <input
          type="range"
          min={1}
          max={3}
          step={0.01}
          value={zoom}
          onChange={(e) => setZoom(Number(e.target.value))}
          className="flex-1"
        />
      </div>
    </div>
  )
}
