import { PrismaClient } from '@prisma/client'

function createPrismaClient() {
  return new PrismaClient({
    // Never load password hashes unless a query explicitly asks for it
    omit: { user: { password: true } },
    log: process.env.NODE_ENV === 'development'
      ? ['error', 'warn']  // Show minimal logs in development
      : []                 // No logs in production
  })
}

// Typed from the constructor so the global omit shows up in query result types
export type AppPrismaClient = ReturnType<typeof createPrismaClient>

const globalForPrisma = global as unknown as { prisma: AppPrismaClient }

export const prisma = globalForPrisma.prisma || createPrismaClient()

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma
