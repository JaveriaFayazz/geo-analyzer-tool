import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react"
import type { AuthResponse, User } from "@/lib/api"

type AuthContextValue = {
  token: string | null
  user: User | null
  isAuthenticated: boolean
  setSession: (session: AuthResponse) => void
  updateUser: (user: User) => void
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

function readUser() {
  const rawUser = localStorage.getItem("user")

  if (!rawUser) {
    return null
  }

  try {
    return JSON.parse(rawUser) as User
  } catch {
    localStorage.removeItem("user")
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState(() => localStorage.getItem("token"))
  const [user, setUser] = useState<User | null>(() => readUser())

  const setSession = useCallback((session: AuthResponse) => {
    localStorage.setItem("token", session.token)
    localStorage.setItem("user", JSON.stringify(session.user))
    setToken(session.token)
    setUser(session.user)
  }, [])

  const updateUser = useCallback((nextUser: User) => {
    localStorage.setItem("user", JSON.stringify(nextUser))
    setUser(nextUser)
  }, [])

  const logout = useCallback(() => {
    localStorage.removeItem("token")
    localStorage.removeItem("user")
    setToken(null)
    setUser(null)
  }, [])

  const value = useMemo(
    () => ({
      token,
      user,
      isAuthenticated: Boolean(token),
      setSession,
      updateUser,
      logout,
    }),
    [logout, setSession, token, updateUser, user]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const value = useContext(AuthContext)

  if (!value) {
    throw new Error("useAuth must be used inside AuthProvider")
  }

  return value
}
