import { getAuthSession } from '@/lib/auth'
import { MIN_PASSWORD_LENGTH } from '@/lib/config/game_config'
import { prisma } from '@/lib/prisma'
import { compare, hash } from 'bcryptjs'
import { NextResponse } from 'next/server'

export async function PUT(req: Request, { params }: { params: Promise<{ userName: string }> }) {
  const { userName } = await params

  const session = await getAuthSession()
  if (!session?.user || (session.user.userName != userName && session.user.userId != 'vince')) {
    return new NextResponse('Unauthorized', { status: 401 })
  }

  const body = await req.json().catch(() => null)
  const password = body?.password
  const currentPassword = body?.currentPassword

  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    return new NextResponse(`Password is too short (minimum ${MIN_PASSWORD_LENGTH} characters)`, { status: 400 })
  }

  const user = await prisma.user.findUnique({
    where: { userName },
    select: { userId: true, password: true },
  })
  if (!user) return new NextResponse('User not found', { status: 404 })

  // Changing your own password takes the current one, so a borrowed session can't
  // take over the account. An admin resetting someone else's doesn't have it.
  if (user.userId === session.user.userId) {
    if (typeof currentPassword !== 'string' || !(await compare(currentPassword, user.password))) {
      return new NextResponse('Current password is incorrect', { status: 403 })
    }
  }

  await prisma.user.update({
    where: { userId: user.userId },
    data: { password: await hash(password, 10) },
  })

  return NextResponse.json({ success: true })
}
