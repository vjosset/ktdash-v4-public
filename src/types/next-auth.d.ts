// Shapes of the auth data NextAuth passes around (see src/lib/auth.ts).
// Login goes authorize() -> User -> JWT (signed cookie) -> Session (server and useSession()).
import 'next-auth'
import 'next-auth/jwt'

declare module 'next-auth' {
  /**
   * What authorize() returns at login. This is NextAuth's User, not our own User type in src/types/user.model.ts
   */
  interface User {
    userId: string
    userName: string
    passwordVersion: string
    isAdmin: boolean
  }

  /** The current requester, as seen by the server and by useSession() in the browser. */
  interface Session {
    user: {
      userId: string
      userName: string
      // Read from the database on every request (see the jwt callback), never from the client
      isAdmin: boolean
    }
  }
}

declare module 'next-auth/jwt' {
  /** The claims in the signed session cookie. Only the server reads them. */
  interface JWT {
    userId: string
    userName: string
    passwordVersion: string
    isAdmin: boolean
  }
}
