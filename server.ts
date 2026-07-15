import bcrypt from "bcrypt"
import cors from "cors"
import "dotenv/config"
import { and, desc, eq, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/postgres-js"
import express, { type NextFunction, type Request, type Response } from "express"
import jwt, { type JwtPayload } from "jsonwebtoken"
import natural from "natural"
import postgres from "postgres"
import readingTime from "reading-time"
import { reports, users, type ReportRow, type UserRow } from "./db/schema.ts"

type AuthenticatedRequest = Request & {
  userId?: number
}

type PublicUser = Pick<UserRow, "id" | "name" | "email">

type LoginBody = {
  email?: string
  password?: string
}

type SignupBody = LoginBody & {
  name?: string
}

type ForgotPasswordBody = LoginBody & {
  confirmPassword?: string
}

type ProfileBody = {
  name?: string
  password?: string
}

type AnalyzeBody = {
  content?: string
  url?: string
}

const connectionString = process.env.DATABASE_URL

if (!connectionString) {
  throw new Error("DATABASE_URL is required. Add your Supabase Postgres connection string to .env.")
}

const queryClient = postgres(connectionString, {
  max: 10,
  prepare: false,
  ssl: "require",
})
const db = drizzle(queryClient)

const app = express()

app.use(cors())
app.use(express.json())

async function initializeDatabase() {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      password TEXT NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    )
  `)

  await db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique
    ON users (email)
  `)

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS reports (
      id SERIAL PRIMARY KEY,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      content TEXT,
      word_count INTEGER,
      character_count INTEGER,
      sentence_count INTEGER,
      paragraph_count INTEGER,
      reading_time TEXT,
      keywords TEXT,
      faq_count INTEGER,
      heading_count TEXT,
      bullet_count INTEGER,
      clarity_score INTEGER,
      semantic_score INTEGER,
      source_url TEXT,
      structure_score INTEGER,
      geo_score INTEGER,
      suggestions TEXT,
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    )
  `)
}

function asyncHandler<TRequest extends Request>(
  handler: (req: TRequest, res: Response, next: NextFunction) => Promise<void | Response>
) {
  return (req: TRequest, res: Response, next: NextFunction) => {
    void handler(req, res, next).catch(next)
  }
}

function toPublicUser(user: UserRow): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
  }
}

function serializeReport(row: ReportRow) {
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
  }
}

// In a real deployment this MUST come from an environment variable,
// never hardcoded. Fine for a Final Year Project running locally.
const JWT_SECRET = "geo-analyzer-fyp-secret-key"

app.get("/", (_req, res) => {
  res.send("Backend Running Successfully!")
})

function verifyToken(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization

  if (!authHeader?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "No token provided. Please log in." })
  }

  const token = authHeader.split(" ")[1]

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(401).json({ error: "Invalid or expired token. Please log in again." })
    }

    req.userId = (decoded as JwtPayload).userId as number
    next()
  })
}

app.post("/signup", asyncHandler(async (req: Request<unknown, unknown, SignupBody>, res: Response) => {
  const { name, email, password } = req.body

  if (!name || !email || !password) {
    return res.status(400).json({ error: "Name, email, and password are all required." })
  }

  const [existingUser] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1)

  if (existingUser) {
    return res.status(409).json({ error: "An account with that email already exists." })
  }

  const hashedPassword = await bcrypt.hash(password, 10)
  const [createdUser] = await db
    .insert(users)
    .values({ name, email, password: hashedPassword })
    .returning({ id: users.id, name: users.name, email: users.email })

  if (!createdUser) {
    return res.status(500).json({ error: "Server error. Please try again." })
  }

  const token = jwt.sign({ userId: createdUser.id }, JWT_SECRET, { expiresIn: "7d" })

  res.status(201).json({
    message: "Account created successfully.",
    token,
    user: createdUser,
  })
}))

app.post("/login", asyncHandler(async (req: Request<unknown, unknown, LoginBody>, res: Response) => {
  const { email, password } = req.body

  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are required." })
  }

  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1)

  if (!user) {
    return res.status(401).json({ error: "Invalid email or password." })
  }

  const isMatch = await bcrypt.compare(password, user.password)

  if (!isMatch) {
    return res.status(401).json({ error: "Invalid email or password." })
  }

  const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: "7d" })

  res.json({
    message: "Login successful.",
    token,
    user: toPublicUser(user),
  })
}))

app.post("/forgot-password", asyncHandler(async (req: Request<unknown, unknown, ForgotPasswordBody>, res: Response) => {
  const { email, password, confirmPassword } = req.body

  if (!email || !password || !confirmPassword) {
    return res.status(400).json({ error: "Email, new password, and confirmation are required." })
  }

  if (password !== confirmPassword) {
    return res.status(400).json({ error: "Passwords do not match." })
  }

  if (password.length < 6) {
    return res.status(400).json({ error: "Password must be at least 6 characters." })
  }

  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1)

  if (!user) {
    return res.status(404).json({ error: "No account was found for that email address." })
  }

  const hashedPassword = await bcrypt.hash(password, 10)

  await db.update(users).set({ password: hashedPassword }).where(eq(users.id, user.id))

  res.json({ message: "Password updated successfully. You can now log in with your new password." })
}))

app.patch("/profile", verifyToken, asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { name, password } = req.body as ProfileBody
  const cleanName = typeof name === "string" ? name.trim() : ""
  const cleanPassword = typeof password === "string" ? password : ""

  if (!cleanName) {
    return res.status(400).json({ error: "Name is required." })
  }

  if (!req.userId) {
    return res.status(401).json({ error: "Invalid or expired token. Please log in again." })
  }

  if (cleanPassword && cleanPassword.length < 6) {
    return res.status(400).json({ error: "Password must be at least 6 characters." })
  }

  const hashedPassword = cleanPassword ? await bcrypt.hash(cleanPassword, 10) : null
  const values = hashedPassword ? { name: cleanName, password: hashedPassword } : { name: cleanName }
  const [user] = await db
    .update(users)
    .set(values)
    .where(eq(users.id, req.userId))
    .returning({ id: users.id, name: users.name, email: users.email })

  if (!user) {
    return res.status(404).json({ error: "User not found." })
  }

  res.json({
    message: "Profile updated successfully.",
    user,
  })
}))

app.get("/reports", verifyToken, asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  if (!req.userId) {
    return res.status(401).json({ error: "Invalid or expired token. Please log in again." })
  }

  const rows = await db.select().from(reports).where(eq(reports.userId, req.userId)).orderBy(desc(reports.createdAt))

  res.json(rows.map(serializeReport))
}))

app.delete("/reports/:id", verifyToken, asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  if (!req.userId) {
    return res.status(401).json({ error: "Invalid or expired token. Please log in again." })
  }

  const reportId = Number(req.params.id)

  if (!Number.isInteger(reportId) || reportId <= 0) {
    return res.status(400).json({ error: "Invalid report id." })
  }

  const [deletedReport] = await db
    .delete(reports)
    .where(and(eq(reports.id, reportId), eq(reports.userId, req.userId)))
    .returning({ id: reports.id })

  if (!deletedReport) {
    return res.status(404).json({ error: "Report not found." })
  }

  res.json({ message: "Report deleted successfully." })
}))

async function extractTextFromUrl(rawUrl: string) {
  let pageUrl: URL

  try {
    pageUrl = new URL(rawUrl)
  } catch {
    throw new Error("Enter a valid webpage URL.")
  }

  if (!["http:", "https:"].includes(pageUrl.protocol)) {
    throw new Error("Only HTTP and HTTPS webpage links are supported.")
  }

  const response = await fetch(pageUrl)

  if (!response.ok) {
    throw new Error(`Could not fetch webpage. Status ${response.status}.`)
  }

  const html = await response.text()

  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, "\n# $1\n")
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, "\n## $1\n")
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, "\n### $1\n")
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, "\n- $1\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, "\"")
    .replace(/&#39;/gi, "'")
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/\n\s+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

function buildSuggestions(metrics: {
  words: number
  sentences: number
  avgSentenceLength: number
  faqCount: number
  h1: number
  h2: number
  bullets: number
  keywords: string[]
}) {
  const suggestions: string[] = []

  if (metrics.faqCount === 0) {
    suggestions.push("Add more FAQs so AI search engines can match the page to question-style queries.")
  }

  if (metrics.avgSentenceLength > 24) {
    suggestions.push("Simplify long sentences to improve clarity and answer extraction.")
  }

  if (metrics.h1 === 0 || metrics.h2 === 0) {
    suggestions.push("Use clear H1 and H2 headings to make the page structure easier to understand.")
  }

  if (metrics.bullets < 3) {
    suggestions.push("Add bullet lists for benefits, steps, or key takeaways.")
  }

  if (metrics.keywords.length < 3) {
    suggestions.push("Add more topic-specific terms and related phrases for stronger semantic coverage.")
  }

  if (metrics.words < 150) {
    suggestions.push("Expand the content with concise examples, definitions, and use cases.")
  }

  return suggestions.length
    ? suggestions
    : ["Content is well structured for GEO. Keep answers concise and update examples regularly."]
}

app.post("/analyze", verifyToken, async (req: AuthenticatedRequest, res: Response) => {
  const { content: rawContent, url } = req.body as AnalyzeBody
  const cleanUrl = typeof url === "string" ? url.trim() : ""
  const pastedContent = typeof rawContent === "string" ? rawContent.trim() : ""
  let content = pastedContent

  try {
    if (!content && cleanUrl) {
      content = await extractTextFromUrl(cleanUrl)
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not analyze the webpage URL."
    return res.status(400).json({ error: message })
  }

  if (!content) {
    return res.status(400).json({
      error: "Paste content or enter a webpage URL before running analysis.",
    })
  }

  if (content.length < 30) {
    return res.status(400).json({
      error: "The analyzer needs at least 30 characters of page text.",
    })
  }

  const words = content
    .split(/\s+/)
    .filter((word) => word.trim() !== "").length

  const characters = content.length

  const sentences = content
    .split(/[.!?]+/)
    .filter((sentence) => sentence.trim() !== "").length

  const paragraphs = content
    .split("\n")
    .filter((paragraph) => paragraph.trim() !== "").length

  const readingStats = readingTime(content)

  const tfidf = new natural.TfIdf()
  tfidf.addDocument(content)

  const keywords = tfidf.listTerms(0).slice(0, 5).map((item) => item.term)

  const sentenceArray = content
    .split(/[.!?]+/)
    .filter((sentence) => sentence.trim() !== "")

  const summary = sentenceArray.length > 0
    ? `${sentenceArray.slice(0, 2).join(". ")}.`.replace(/\s+/g, " ").trim()
    : ""

  const faqCount = (content.match(/\?/g) || []).length
  const h1 = (content.match(/^# /gm) || []).length
  const h2 = (content.match(/^## /gm) || []).length
  const h3 = (content.match(/^### /gm) || []).length
  const bullets = (content.match(/^[-*] /gm) || []).length

  const avgSentenceLength = sentences > 0 ? words / sentences : words

  const clarityScore = Math.max(
    20,
    Math.min(100, Math.round(100 - Math.max(0, avgSentenceLength - 14) * 3 + (paragraphs > 1 ? 8 : 0)))
  )

  const semanticScore = Math.min(100, Math.round(keywords.length * 12 + (words > 150 ? 20 : 0) + (h2 > 0 ? 10 : 0) + (faqCount > 0 ? 10 : 0)))

  const readability = clarityScore >= 80 ? "Excellent" : clarityScore >= 60 ? "Good" : "Basic"

  const structureScore =
    (faqCount > 0 ? 30 : 0) +
    (h1 > 0 ? 20 : 0) +
    (h2 > 0 ? 20 : 0) +
    (h3 > 0 ? 10 : 0) +
    (bullets > 2 ? 20 : 0)

  const suggestions = buildSuggestions({
    words,
    sentences,
    avgSentenceLength,
    faqCount,
    h1,
    h2,
    bullets,
    keywords,
  })

  const geoScore = Math.min(
    100,
    Math.round(clarityScore * 0.35 + semanticScore * 0.25 + structureScore * 0.3 + (faqCount > 0 ? 10 : 0))
  )

  if (!req.userId) {
    return res.status(401).json({ error: "Invalid or expired token. Please log in again." })
  }

  try {
    await db.insert(reports).values({
      userId: req.userId,
      content,
      wordCount: words,
      characterCount: characters,
      sentenceCount: sentences,
      paragraphCount: paragraphs,
      readingTime: readingStats.text,
      keywords: JSON.stringify(keywords),
      faqCount,
      headingCount: `H1:${h1}, H2:${h2}, H3:${h3}`,
      bulletCount: bullets,
      clarityScore,
      semanticScore,
      sourceUrl: cleanUrl || null,
      structureScore,
      geoScore,
      suggestions: suggestions.join("\n"),
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error("Error saving report:", message)
  }

  res.json({
    words,
    characters,
    sentences,
    paragraphs,
    sourceType: cleanUrl && !pastedContent ? "url" : "text",
    sourceUrl: cleanUrl || undefined,
    clarityScore,
    semanticScore,
    geoScore,
    readability,
    readingTime: readingStats.text,
    keywords,
    faqCount,
    h1,
    h2,
    h3,
    bullets,
    structureScore,
    summary,
    suggestions,
  })
})

const PORT = process.env.PORT || 5000

initializeDatabase()
  .then(() => {
    console.log("Connected to Supabase Postgres database.")

    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`)
    })
  })
  .catch((err: unknown) => {
    const message = err instanceof Error ? err.message : String(err)
    console.error("Database connection failed:", message)
    process.exit(1)
  })
