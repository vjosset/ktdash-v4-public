import { GAME, PORTRAIT_SIZE } from '@/lib/config/game_config'
import { Metadata } from 'next'
import { headers } from 'next/headers'

interface MetadataImage {
  url: string
  width?: number
  height?: number
  alt?: string
}

interface MetadataParams {
  title?: string
  description?: string
  images?: MetadataImage[]
  keywords?: string[],
  pagePath: string
}

export async function generatePageMetadata({
  title,
  description,
  images = [],
  keywords = [],
  pagePath = '/'
}: MetadataParams): Promise<Metadata> {
  const headersList = headers()
  const host = (await headersList).get('host')
  const baseUrl = `https://${host}`

  const canonicalUrl = baseUrl + pagePath

  // Default values
  const pageTitle = title ? `${title} - ${GAME.NAME}` : GAME.NAME
  const pageDescription = description || `${GAME.NAME} is a web-based application for running your KillTeam games.`
  
  const normalizedImages = images.map((img) => ({
    url: img.url.startsWith('http') ? img.url : `${baseUrl}${img.url}`,
    width: img.width || PORTRAIT_SIZE.width,
    height: img.height || PORTRAIT_SIZE.height,
    alt: img.alt || pageTitle,
  }))

  const firstImage = normalizedImages[0] || null

  return {
    title: pageTitle,
    description: pageDescription,
    keywords: [
      'killteam',
      'list builder',
      'roster builder',
      'battle tracker',
      'dashboard',
      ...keywords,  // Page-specific keywords,
      'skirmish game',
      'wargame',
      'free',
      'compendium',
      'grimdark',
      'sci-fi',
      'miniatures'
    ],

    // Canonical URL for SEO
    alternates: {
      canonical: canonicalUrl,
    },
    
    // OpenGraph
    openGraph: {
      title: pageTitle,
      description: pageDescription,
      url: baseUrl,
      siteName: GAME.NAME,
      images: normalizedImages,
      type: 'website',
      locale: 'en_US',
    },

    // Twitter
    twitter: {
      card: 'summary_large_image',
      title: pageTitle,
      description: pageDescription,
      images: normalizedImages
    },

    // Additional metadata
    robots: {
      index: true,
      follow: true,
    },
    
    metadataBase: new URL(baseUrl),
  }
}
