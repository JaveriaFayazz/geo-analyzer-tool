import bcrypt from "bcrypt"
import cors from "cors"
import "dotenv/config"
import { and, desc, eq, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/postgres-js"
import express, { type NextFunction, type Request, type Response } from "express"
import jwt, { type JwtPayload } from "jsonwebtoken"
import postgres from "postgres"
import readingTime from "reading-time"
import { reports, users, type ReportRow, type UserRow } from "./db/schema.ts"
import { analyzeGeo, type PageMeta } from "./geo-scoring.ts"
import { extractPageFromUrl, type ExtractionMethod } from "./page-extractor.ts"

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
  query?: string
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

  // v2: store the target question and the full factor breakdown (JSON)
  await db.execute(sql`ALTER TABLE reports ADD COLUMN IF NOT EXISTS search_query TEXT`)
  await db.execute(sql`ALTER TABLE reports ADD COLUMN IF NOT EXISTS geo_details TEXT`)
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

app.post("/analyze", verifyToken, async (req: AuthenticatedRequest, res: Response) => {
  const { content: rawContent, url, query: rawQuery } = req.body as AnalyzeBody
  const cleanUrl = typeof url === "string" ? url.trim() : ""
  const pastedContent = typeof rawContent === "string" ? rawContent.trim() : ""
  const query = typeof rawQuery === "string" ? rawQuery.trim().slice(0, 300) : ""
  let content = pastedContent
  let meta: PageMeta = {}
  let extraction: { method: ExtractionMethod; title: string; finalUrl: string } | null = null

  try {
    if (!content && cleanUrl) {
      const page = await extractPageFromUrl(cleanUrl)
      content = page.text
      meta = page.meta
      extraction = { method: page.method, title: page.title, finalUrl: page.finalUrl }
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

  if (!req.userId) {
    return res.status(401).json({ error: "Invalid or expired token. Please log in again." })
  }

  const analysis = analyzeGeo({ content, query, meta })
  const readingStats = readingTime(content)
  const factor = (key: string) => analysis.factors.find((f) => f.key === key)?.score ?? null
  const m = analysis.metrics

  // Older dashboard fields are kept, now filled from v2 factors:
  // clarity = readability, semantic = relevance (or completeness without a question), structure = structure.
  const clarityScore = factor("readability") ?? 0
  const semanticScore = factor("relevance") ?? factor("completeness") ?? 0
  const structureScore = factor("structure") ?? 0
  const readability = clarityScore >= 80 ? "Excellent" : clarityScore >= 60 ? "Good" : "Basic"
  const details = { version: analysis.version, grade: analysis.grade, factors: analysis.factors, legacy: analysis.legacy, metrics: m }

  try {
    await db.insert(reports).values({
      userId: req.userId,
      content,
      wordCount: m.words,
      characterCount: m.characters,
      sentenceCount: m.sentences,
      paragraphCount: m.paragraphs,
      readingTime: readingStats.text,
      keywords: JSON.stringify(analysis.keywords),
      faqCount: m.faqPairs,
      headingCount: `H1:${m.h1}, H2:${m.h2}, H3:${m.h3}, Plain:${m.plainHeadings}`,
      bulletCount: m.listItems,
      clarityScore,
      semanticScore,
      sourceUrl: cleanUrl || null,
      structureScore,
      geoScore: analysis.geoScore,
      suggestions: analysis.suggestions.join("\n"),
      searchQuery: query || null,
      geoDetails: JSON.stringify(details),
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error("Error saving report:", message)
  }

  res.json({
    words: m.words,
    characters: m.characters,
    sentences: m.sentences,
    paragraphs: m.paragraphs,
    sourceType: cleanUrl && !pastedContent ? "url" : "text",
    sourceUrl: cleanUrl || undefined,
    query: query || undefined,
    clarityScore,
    semanticScore,
    geoScore: analysis.geoScore,
    grade: analysis.grade,
    readability,
    readingTime: readingStats.text,
    keywords: analysis.keywords,
    faqCount: m.faqPairs,
    h1: m.h1,
    h2: m.h2,
    h3: m.h3,
    bullets: m.listItems,
    structureScore,
    summary: analysis.summary,
    suggestions: analysis.suggestions,
    factors: analysis.factors,
    legacy: analysis.legacy,
    evidence: { statistics: m.statistics, quotations: m.quotations, citations: m.citations },
    extraction: extraction ?? undefined,
    extractedText: extraction ? content.slice(0, 30000) : undefined,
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
    console.error("Database connection failed:", err)
    process.exit(1)
  })
