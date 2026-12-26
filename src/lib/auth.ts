import { prisma } from '@/lib/prisma'
import { compare } from 'bcryptjs'
import { createHash } from 'crypto'
import { NextAuthOptions, getServerSession } from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'

declare module 'next-auth' {
  interface User {
    userId: string
    userName: string
    passwordVersion?: string
  }
  interface Session {
    user: User & {
      userId: string
      userName: string
    }
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    userId: string
    userName: string
    passwordVersion?: string
  }
}

// Fingerprint of the stored password hash. Kept in the session token so that changing the
// password (including an admin reset) invalidates every session issued before the change.
function getPasswordVersion(passwordHash: string): string {
  return createHash('sha256').update(passwordHash).digest('hex').slice(0, 16)
}

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        userName: { label: 'User Name', type: 'text' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        if (!credentials?.userName || !credentials?.password) {
          return null
        }

        const user = await prisma.user.findUnique({
          where: { userName: credentials.userName },
          select: { userId: true, userName: true, password: true },
        })
        if (!user) {
          return null
        }

        const isValid = await compare(credentials.password, user.password)
        if (!isValid) {
          return null
        }

        return {
          id: user.userId,
          userId: user.userId,
          userName: user.userName,
          passwordVersion: getPasswordVersion(user.password),
        }
      },
    }),
  ],
  session: { strategy: 'jwt' },
  pages: {
    signIn: '/auth/login',
  },
  callbacks: {
    async session({ session, token }) {
      if (session.user && token) {
        session.user.userId = token.userId as string
        session.user.userName = token.userName as string
      }
      return session
    },
    async jwt({ token, user }) {
      if (user) {
        token.id = user.userId
        token.userId = user.userId
        token.userName = user.userName
        token.passwordVersion = user.passwordVersion
        return token
      }

      let row: { password: string } | null
      try {
        row = await prisma.user.findUnique({
          where: { userId: token.userId },
          select: { password: true },
        })
      } catch (err) {
        // A database hiccup must not log everyone out
        console.error('Could not verify session:', err)
        return token
      }

      // Throwing makes NextAuth treat the session as logged out
      if (!row) throw new Error('Session user no longer exists')
      const passwordVersion = getPasswordVersion(row.password)
      if (token.passwordVersion && token.passwordVersion !== passwordVersion) {
        throw new Error('Session revoked by password change')
      }

      // Sessions from before this check existed have no version yet: adopt the current one
      token.passwordVersion = passwordVersion
      return token
    }
  },
}

export function getAuthSession() {
  return getServerSession(authOptions)
}
