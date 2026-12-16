export type User = {
  id: number
  name: string
  email: string
}

export type AuthResponse = {
  message: string
  token: string
  user: User
}

export type ProfileResponse = {
  message: string
  user: User
}

export type MessageResponse = {
  message: string
}

export type GeoFactor = {
  key: "evidence" | "relevance" | "trust" | "freshness" | "completeness" | "readability" | "structure"
  label: string
  score: number | null
  weight: number
  effectiveWeight: number
  why: string
  details: Record<string, number | string | boolean | null>
}

export type LegacyScores = {
  clarityScore: number
  semanticScore: number
  structureScore: number
  geoScore: number
}

export type AnalyzeResult = {
  sourceType: "text" | "url"
  sourceUrl?: string
  words: number
  characters: number
  sentences: number
  paragraphs: number
  clarityScore: number
  semanticScore: number
  geoScore: number
  readability: string
  readingTime: string
  keywords: string[]
  faqCount: number
  h1: number
  h2: number
  h3: number
  bullets: number
  structureScore: number
  summary: string
  suggestions: string[]
  query?: string
  grade?: string
  factors?: GeoFactor[]
  legacy?: LegacyScores
  evidence?: { statistics: number; quotations: number; citations: number }
  extraction?: { method: "readability" | "basic"; title: string; finalUrl: string }
  extractedText?: string
}

export type Report = {
  id: number
  userId: number
  content: string
  wordCount: number
  characterCount: number
  sentenceCount: number
  paragraphCount: number
  readingTime: string
  keywords: string
  faqCount: number
  headingCount: string
  bulletCount: number
  clarityScore?: number | null
  semanticScore?: number | null
  sourceUrl?: string | null
  structureScore: number
  geoScore: number
  suggestions: string
  searchQuery?: string | null
  geoDetails?: string | null
  createdAt: string
}

const API_URL = import.meta.env.VITE_API_URL ?? "https://geo-analyzer-tool.onrender.com"

type RequestOptions = RequestInit & {
  token?: string | null
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers = new Headers(options.headers)

  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json")
  }

  if (options.token) {
    headers.set("Authorization", `Bearer ${options.token}`)
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
  })

  const data = await response.json().catch(() => null)

  if (!response.ok) {
    const message =
      data && typeof data.error === "string"
        ? data.error
        : `Request failed with status ${response.status}`

    throw new Error(message)
  }

  return data as T
}

export function login(email: string, password: string) {
  return request<AuthResponse>("/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  })
}

export function signup(name: string, email: string, password: string) {
  return request<AuthResponse>("/signup", {
    method: "POST",
    body: JSON.stringify({ name, email, password }),
  })
}

export function resetPassword(email: string, password: string, confirmPassword: string) {
  return request<MessageResponse>("/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email, password, confirmPassword }),
  })
}

export function updateProfile(name: string, password: string, token: string) {
  return request<ProfileResponse>("/profile", {
    method: "PATCH",
    token,
    body: JSON.stringify({ name, password }),
  })
}

export function analyzeContent(content: string, url: string, token: string, query = "") {
  return request<AnalyzeResult>("/analyze", {
    method: "POST",
    token,
    body: JSON.stringify({ content, url, query }),
  })
}

export function getReports(token: string) {
  return request<Report[]>("/reports", {
    method: "GET",
    token,
  })
}

export function deleteReport(reportId: number, token: string) {
  return request<MessageResponse>(`/reports/${reportId}`, {
    method: "DELETE",
    token,
  })
}
