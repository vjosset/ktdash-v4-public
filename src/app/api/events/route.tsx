import { getAuthSession } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { cookies, headers } from 'next/headers'
import { NextResponse, userAgent } from 'next/server'
import { isbot } from 'isbot'

const VISIT_COOKIE = 'ktd_visit'
const VISIT_TTL_SECONDS = 30 * 60 // 30-minute inactivity window
const VISITOR_COOKIE = 'ktd_visitor'
const VISITOR_TTL_SECONDS = 400 * 24 * 60 * 60 // 400 days (Safari ITP caps server-set cookies here)

// Allow only POST requests
export async function POST(req: Request) {
  try {
    // Crawlers that execute JS still reach this endpoint after rendering a page.
    // Acknowledge without recording (and without minting visit cookies) so they
    // can crawl freely without inflating visit metrics.
    const ua = userAgent(req).ua
    if (isbot(ua)) {
      return new NextResponse(null, { status: 204 })
    }

    const body = await req.json()
    const session = await getAuthSession()
    const userId = session?.user.userId ?? '[anon]'
    const headersList = await headers()
    const userIp = headersList.get('x-forwarded-for') ?? ''

    const cookieStore = await cookies()
    const visitId = cookieStore.get(VISIT_COOKIE)?.value ?? crypto.randomUUID()
    const visitorId = cookieStore.get(VISITOR_COOKIE)?.value ?? crypto.randomUUID()

    const event = await prisma.webEvent.create({
      data: {
        eventType: (body.t ?? '').substring(0, 50),
        action: (body.a ?? '').substring(0, 45),
        label: (body.l ?? '').substring(0, 45),
        var1: (body.v1 ?? '').substring(0, 45),
        var2: (body.v2 ?? '').substring(0, 45),
        var3: (body.v3 ?? '').substring(0, 45),
        url: (body.u ?? '').substring(0, 500),
        sessionType: (body.s ?? '').substring(0, 50),
        referrer: (body.r ?? '').substring(0, 500),
        userAgent: ua,
        userIp: userIp,
        userId: userId,
        visitId: visitId,
        visitorId: visitorId
      },
    })

    const response = NextResponse.json({ status: 'OK', eventId: event.eventId }, { status: 201 })

    // Refresh the visit cookie on every request to implement a rolling inactivity window
    response.cookies.set(VISIT_COOKIE, visitId, {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: VISIT_TTL_SECONDS,
    })

    // Refresh the visitor cookie on every request too, so the 400-day window rolls
    // forward for anyone who keeps coming back
    response.cookies.set(VISITOR_COOKIE, visitorId, {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: VISITOR_TTL_SECONDS,
    })

    return response
  } catch (error) {
    console.error('Failed to record event:', error)
    return NextResponse.json({ error: 'Failed to record event' }, { status: 500 })
  }
}

// (Optional) handle OPTIONS preflight
export function OPTIONS() {
  return NextResponse.json({}, { status: 204 })
}
