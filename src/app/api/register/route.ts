import { MIN_PASSWORD_LENGTH } from '@/lib/config/game_config'
import { prisma } from '@/lib/prisma'
import { genId } from '@/lib/utils/utils'
import { RosterService } from '@/services'
import { hash } from 'bcryptjs'
import { NextResponse } from 'next/server'

export async function POST(req: Request) {
  const { userName, password } = await req.json()

  if (typeof userName !== 'string' || typeof password !== 'string' || !userName || !password) {
    return new NextResponse('Missing fields', { status: 400 })
  }

  if (userName.length < 4) {
    return new NextResponse('UserName is too short (minimum 4 characters)', { status: 400 })
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    return new NextResponse(`Password is too short (minimum ${MIN_PASSWORD_LENGTH} characters)`, { status: 400 })
  }

  // Reject usernames with disallowed characters
  const validUsernamePattern = /^[a-zA-Z0-9_-]+$/
  if (!validUsernamePattern.test(userName)) {
    return new NextResponse('Username can only contain letters, numbers, dashes, and underscores', { status: 400 })
  }

  const existing = await prisma.user.findUnique({ where: { userName } })
  if (existing) {
    return new NextResponse('User already exists', { status: 409 })
  }

  const hashed = await hash(password, 10)

  const user = await prisma.user.create({
    data: {
      userId: genId(),
      userName,
      password: hashed,
    },
  })

  if (!user) return new NextResponse('Could not register new user', { status: 500 })

  // Now clone the default roster
  RosterService.cloneRoster('IMP-AOD', user.userId, 'Sample Roster')

  return NextResponse.json({ success: true, userid: user.userId })
}
