import HelpButton from '@/components/help/HelpButton'
import PageTitle from '@/components/ui/PageTitle'
import { GAME } from '@/lib/config/game_config'
import { generatePageMetadata } from '@/lib/utils/generateMetadata'
import { getRosterPortraitUrl } from '@/lib/utils/imageUrls'
import { BattleService, UserService } from '@/services'
import { getAuthSession } from '@/src/lib/auth'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import UserPageClient from './UserPageClient'
export const revalidate = 60

// generateMetadata and the page share one load per request. Arguments are
// primitives so React's cache can match them.
const getUserByUsername = cache((userName: string, viewerUserId?: string) =>
  UserService.getUserByUsername(userName, { viewerUserId })
)

export async function generateMetadata({ params }: { params: Promise<{ userName: string }> }) {
  const { userName } = await params
  const session = await getAuthSession()
  const user = await getUserByUsername(userName, session?.user?.userId)

  if (!user) {
    return {
      title: 'User Not Found',
    }
  }

  const imageUrls = user.rosters?.
    filter((r) => r.hasCustomPortrait).
    map((r) => getRosterPortraitUrl(r.rosterId)).
    slice(0, 5)
  
  if (!imageUrls || imageUrls.length < 1) {
    const firstRoster = user.rosters?.[0]
    const kt = firstRoster?.killteam
    if (kt?.killteamId) {
      const fallback = (kt.isHomebrew || kt.factionId === 'HBR')
        ? `/api/killteams/${kt.killteamId}/portrait`
        : `/img/killteams/${kt.killteamId}.webp`
      imageUrls?.push(fallback)
    }
  }

  return generatePageMetadata({
    title: `${user.userName}'s KillTeam Rosters`,
    description: `View and import ${user.userName}'s KillTeam rosters on ${GAME.NAME}.`,
    keywords: [user.userName, 'user', 'roster'],
    images: imageUrls?.map((img) => {
      return { url: img}
    }),
    pagePath: `/users/${user.userName}`
  })
}

export default async function UserPage({ params, searchParams }: { params: Promise<{ userName: string }>, searchParams?: Promise<{ welcome?: string }> }) {
  const { userName } = await params
  const { welcome } = (await searchParams) ?? {}

  const session = await getAuthSession()

  const user = await getUserByUsername(userName, session?.user?.userId)

  if (!user) return notFound()

  const isOwner = session?.user?.userId === user.userId

  // Viewer-aware, so this must never be cached across viewers. Reading the
  // session above already makes the route dynamic, which overrides revalidate.
  const battlesEnabled = process.env.NEXT_PUBLIC_ENABLE_BATTLES === 'true'
  const battles = battlesEnabled
    ? (await BattleService.getBattlesForUser(user.userId, session?.user?.userId)).map(b => b.toPlain())
    : []

  return (
    <div className="px-1 py-8 max-w-7xl mx-auto">
      <div className="text-center mb-8 relative">
        <PageTitle>
          {user.userName}
        </PageTitle>
        {isOwner && (
          <div className="absolute top-0 right-0 flex items-center gap-3">
            <HelpButton autoOpen={welcome === '1'} />
          </div>
        )}
      </div>
      
      <UserPageClient 
        user={user.toPlain()}
        isOwner={isOwner}
        userName={user.userName}
        battles={battles}
      />
    </div>
  )
}
