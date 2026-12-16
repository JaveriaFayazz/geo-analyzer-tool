/**
 * GEO Analyzer — scoring engine v2
 *
 * v1 scored mostly readability and formatting (closer to classic SEO).
 * v2 scores the signals that generative-engine research links to being cited:
 *
 *   1. Evidence      statistics, quotations, cited sources   (Aggarwal et al., KDD 2024)
 *   2. Relevance     does the page answer the target question (Vishwakarma et al., SIGIR 2026)
 *   3. Trust         confident, evidence-backed, not hype / keyword-stuffed (SIGIR 2026; KDD 2024)
 *   4. Freshness     recent publish / update date             (SIGIR 2026)
 *   5. Completeness  definitions, examples, steps, comparisons, enough depth
 *   6. Readability   Flesch Reading Ease with a safer sentence splitter
 *   7. Structure     headings, lists, real FAQ pairs, answer-first opening (mixed evidence → low weight)
 *
 * The weights below are PROVISIONAL. They are informed by the research above but have not
 * been fitted to data yet. The research plan is to collect real AI citations and learn them.
 *
 * The file has no dependencies so it can be unit-tested on its own.
 */

export type FactorKey =
  | "evidence"
  | "relevance"
  | "trust"
  | "freshness"
  | "completeness"
  | "readability"
  | "structure"

export type GeoFactor = {
  key: FactorKey
  label: string
  score: number | null // null = not measured (e.g. relevance without a target question)
  weight: number // provisional weight out of 100
  effectiveWeight: number // weight after re-normalising over measured factors
  why: string // one-line explanation of the score
  details: Record<string, number | string | boolean | null>
}

export type LegacyScores = {
  clarityScore: number
  semanticScore: number
  structureScore: number
  geoScore: number
}

export type PageMeta = {
  publishedDate?: string | null
  modifiedDate?: string | null
}

export type GeoAnalysis = {
  version: 2
  geoScore: number
  grade: string
  factors: GeoFactor[]
  legacy: LegacyScores
  metrics: {
    words: number
    characters: number
    sentences: number
    paragraphs: number
    avgSentenceLength: number
    fleschReadingEase: number
    h1: number
    h2: number
    h3: number
    plainHeadings: number
    listItems: number
    faqPairs: number
    hasFaqSection: boolean
    statistics: number
    quotations: number
    citations: number
  }
  keywords: string[]
  summary: string
  suggestions: string[]
}

export const FACTOR_WEIGHTS: Record<FactorKey, number> = {
  evidence: 30,
  relevance: 20,
  trust: 15,
  freshness: 10,
  completeness: 10,
  readability: 8,
  structure: 7,
}

const FACTOR_LABELS: Record<FactorKey, string> = {
  evidence: "Evidence (stats, quotes, sources)",
  relevance: "Relevance to the question",
  trust: "Trust & tone",
  freshness: "Freshness",
  completeness: "Completeness",
  readability: "Readability",
  structure: "Structure",
}

// ---------------------------------------------------------------------------
// Text helpers
// ---------------------------------------------------------------------------

const STOPWORDS = new Set(
  `a about above after again against all also am an and any are as at be because been before being below
  between both but by can could did do does doing down during each few for from further had has have having
  he her here hers herself him himself his how i if in into is it its itself just let me more most my myself
  no nor not now of off on once only or other our ours ourselves out over own same she should so some such
  than that the their theirs them themselves then there these they this those through to too under until up
  very was we were what when where which while who whom why will with would you your yours yourself
  yourselves get got make made use used using one two new like also many much may might must can't don't
  it's i'm you're we're they're isn't aren't wasn't weren't won't wouldn't shouldn't couldn't via per etc
  vs either neither every within without upon onto toward towards whether`
    .split(/\s+/)
    .filter(Boolean)
)

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
const DEFINITION = /\b(?:(?:is|are) (?:a|an|the)\b|refers to|means|is defined as|stands for|is when)/i
const clamp = (value: number, min = 0, max = 100) => Math.min(max, Math.max(min, value))
const round = (value: number) => Math.round(value)
const ratio = (value: number, target: number) => (target <= 0 ? 0 : Math.min(1, value / target))

/** Very light stemmer: enough to match "optimize/optimizes/optimized/optimizing". */
export function stem(word: string): string {
  let w = word.toLowerCase().replace(/'s$/, "")
  if (w.length <= 3) return w
  if (w.endsWith("ies") && w.length > 4) return w.slice(0, -3) + "y"
  if (w.endsWith("ing") && w.length > 5) w = w.slice(0, -3)
  else if (w.endsWith("ed") && w.length > 4) w = w.slice(0, -2)
  else if (w.endsWith("es") && w.length > 4 && /(ss|x|ch|sh|z)es$/.test(w)) w = w.slice(0, -2)
  else if (w.endsWith("s") && !w.endsWith("ss") && w.length > 3) w = w.slice(0, -1)
  if (w.endsWith("e") && w.length > 4) w = w.slice(0, -1)
  return w
}

export function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9]+(?:'[a-z]+)?/g) || []).filter((t) => t.length > 0)
}

function contentStems(text: string): string[] {
  return tokenize(text)
    .filter((t) => !STOPWORDS.has(t) && !/^\d+$/.test(t) && t.length > 2)
    .map(stem)
}

const ABBREVIATIONS = [
  "e.g.", "i.e.", "etc.", "vs.", "Dr.", "Mr.", "Mrs.", "Ms.", "Prof.", "Sr.", "Jr.", "St.", "No.", "Fig.",
  "Inc.", "Ltd.", "Co.", "Corp.", "U.S.", "U.K.", "U.N.", "a.m.", "p.m.", "approx.", "al.", "Jan.", "Feb.",
  "Mar.", "Apr.", "Jun.", "Jul.", "Aug.", "Sep.", "Sept.", "Oct.", "Nov.", "Dec.",
]

const DOT = "․" // placeholder for "protected" full stops

/** Sentence splitter that does not break on "e.g.", "3.5", "U.S." or URLs. Line breaks also end a sentence. */
export function splitSentences(text: string): string[] {
  let t = text
  for (const abbr of ABBREVIATIONS) {
    const escaped = abbr.replace(/\./g, "\\.")
    t = t.replace(new RegExp(`(^|[\\s(])${escaped}`, "gi"), (m) => m.replace(/\./g, DOT))
  }
  t = t.replace(/(\d)\.(\d)/g, `$1${DOT}$2`) // decimals
  t = t.replace(/\b(https?:\/\/|www\.)\S+/gi, (m) => m.replace(/\./g, DOT)) // URLs
  t = t.replace(/\b([A-Z])\.(?=\s?[A-Z]\.)/g, `$1${DOT}`) // initials like J. K.
  return t
    .split(/(?<=[.!?](?:\[\d+\]|\[[a-z]\]|["”')\]])*)\s+|\n+/)
    .map((s) => s.replace(new RegExp(DOT, "g"), ".").trim())
    .filter((s) => /[A-Za-z0-9]/.test(s))
}

export function countSyllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, "")
  if (!w) return 0
  if (w.length <= 3) return 1
  const trimmed = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "")
  const groups = trimmed.match(/[aeiouy]{1,2}/g)
  return Math.max(1, groups ? groups.length : 1)
}

// ---------------------------------------------------------------------------
// Line / block structure
// ---------------------------------------------------------------------------

const LIST_ITEM = /^\s*(?:[-*•▪◦–]|\d{1,2}[.)])\s+\S/
const MD_HEADING = /^\s*(#{1,6})\s+\S/
const FAQ_HEADING = /\b(faqs?|frequently asked questions|common questions|questions and answers|q\s*&\s*a)\b/i

type LineInfo = { text: string; words: number; kind: "heading" | "list" | "question" | "prose" }

function wordCount(text: string) {
  return text.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length
}

function analyzeLines(content: string) {
  const raw = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  const lines: LineInfo[] = []
  let h1 = 0
  let h2 = 0
  let h3 = 0
  let plainHeadings = 0
  let listItems = 0
  let orderedItems = 0

  raw.forEach((line, index) => {
    const words = wordCount(line)
    const md = line.match(MD_HEADING)
    if (md) {
      const level = md[1].length
      if (level === 1) h1++
      else if (level === 2) h2++
      else h3++
      lines.push({ text: line.replace(MD_HEADING, (m) => m.replace(/#/g, "")).trim(), words, kind: "heading" })
      return
    }
    if (LIST_ITEM.test(line)) {
      listItems++
      if (/^\s*\d{1,2}[.)]\s/.test(line)) orderedItems++
      lines.push({ text: line, words, kind: "list" })
      return
    }
    const next = raw[index + 1]
    const nextWords = next ? wordCount(next) : 0
    // Plain-text heading: short line, starts with a capital/number, no sentence punctuation,
    // and is followed by a longer line. Catches "Introduction", "How it works", etc.
    const looksLikeHeading =
      words >= 1 &&
      words <= 10 &&
      line.length <= 80 &&
      /^[A-Z0-9]/.test(line) &&
      !/[.,;!]$/.test(line) &&
      next !== undefined &&
      nextWords >= Math.max(8, words * 2)
    if (/\?$/.test(line) && words <= 25) {
      lines.push({ text: line, words, kind: "question" })
      return
    }
    if (looksLikeHeading) {
      plainHeadings++
      lines.push({ text: line, words, kind: "heading" })
      return
    }
    lines.push({ text: line, words, kind: "prose" })
  })

  // Real FAQ detection: a question line directly followed by an answer of 5+ words.
  let faqPairs = 0
  lines.forEach((line, index) => {
    const next = lines[index + 1]
    if (line.kind === "question" && next && next.kind !== "question" && next.kind !== "heading" && next.words >= 5) {
      faqPairs++
    }
  })
  const hasFaqSection = lines.some((l) => (l.kind === "heading" || l.kind === "question") && FAQ_HEADING.test(l.text))

  const paragraphs = lines.filter((l) => l.kind === "prose")
  return { lines, h1, h2, h3, plainHeadings, listItems, orderedItems, faqPairs, hasFaqSection, paragraphs }
}

// ---------------------------------------------------------------------------
// Evidence detectors
// ---------------------------------------------------------------------------

const CURRENT_YEAR_FALLBACK = new Date().getFullYear()

/** Numbers that carry information: percentages, money, scaled or unit-bearing numbers, and plain multi-digit figures. */
function countStatistics(sentences: string[], currentYear: number) {
  const statPattern =
    /(?:[$€£¥₹]\s?\d[\d,]*(?:\.\d+)?|\b(?:rs\.?|pkr|usd|eur|inr)\s?\d[\d,]*(?:\.\d+)?|\b\d[\d,]*(?:\.\d+)?\s?(?:%|percent\b|per cent\b|x\b|times\b|million\b|billion\b|trillion\b|thousand\b|lakh\b|crore\b|k\b|m\b|bn\b|kg\b|g\b|mg\b|km\b|m²|ml\b|l\b|gb\b|mb\b|tb\b|ms\b|seconds?\b|minutes?\b|hours?\b|days?\b|weeks?\b|months?\b|years?\b|users?\b|people\b|patients?\b|participants?\b|respondents?\b|customers?\b|companies\b|websites?\b|pages?\b|queries\b|studies\b)|\b\d+(?:\.\d+)?\s?(?:out of|in)\s\d+\b|\b\d{1,3}(?:,\d{3})+(?:\.\d+)?\b|\b\d+\.\d+\b)/gi

  let statistics = 0
  let statSentences = 0
  for (const sentence of sentences) {
    const withoutListNumber = sentence.replace(/^\s*\d{1,2}[.)]\s+/, "")
    const matches = (withoutListNumber.match(statPattern) || []).filter((m) => {
      const n = Number(m.replace(/[^\d.]/g, ""))
      // A bare year ("in 2024") is a date, not a statistic.
      return !(/^\d{4}$/.test(m.trim()) && n >= 1900 && n <= currentYear + 1)
    })
    if (matches.length) {
      statistics += matches.length
      statSentences++
    }
  }
  return { statistics, statSentences }
}

function countQuotations(content: string) {
  const quotePattern = /["“]([^"“”]{12,400})["”]/g
  let quotations = 0
  let attributed = 0
  const attribution = /\b(said|says|stated|states|explained|explains|noted|notes|wrote|writes|told|argues|argued|according to|added|adds|commented|warned|recommends|recommended)\b/i
  let match: RegExpExecArray | null
  while ((match = quotePattern.exec(content)) !== null) {
    if (wordCount(match[1]) < 3) continue
    quotations++
    const around = content.slice(Math.max(0, match.index - 120), Math.min(content.length, match.index + match[0].length + 120))
    if (attribution.test(around)) attributed++
  }
  return { quotations, attributed }
}

function countCitations(content: string) {
  const urls = content.match(/\b(?:https?:\/\/|www\.)[^\s)>\]]+/gi) || []
  const bracketRefs = content.match(/\[\d+(?:\s*[,–-]\s*\d+)*\]/g) || []
  const authorYear = content.match(/\([A-Z][A-Za-z'’-]+(?:\s(?:et al\.?|and|&)\s?[A-Z]?[A-Za-z'’-]*)?,?\s(?:19|20)\d{2}[a-z]?\)/g) || []
  const sourcePhrases =
    content.match(
      /\b(?:according to|data from|research (?:by|from|shows|suggests|found)|a (?:\d{4}\s)?(?:study|survey|report|analysis|paper|review)\s(?:by|from|in|published|conducted)|published (?:in|by)|reported by|as reported|source:|sources:|references?:|cited in|findings from)\b/gi
    ) || []
  const citations = urls.length + bracketRefs.length + authorYear.length + sourcePhrases.length
  return { citations, urls: urls.length, bracketRefs: bracketRefs.length, authorYear: authorYear.length, sourcePhrases: sourcePhrases.length }
}

// ---------------------------------------------------------------------------
// Freshness
// ---------------------------------------------------------------------------

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null
  const cleaned = value.replace(/(\d)(st|nd|rd|th)\b/gi, "$1").trim()
  const time = Date.parse(cleaned)
  if (Number.isNaN(time)) return null
  const date = new Date(time)
  const year = date.getFullYear()
  return year >= 1990 && year <= CURRENT_YEAR_FALLBACK + 2 ? date : null
}

const MONTHS = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)"
const DATE_TEXT = `(?:\\d{4}-\\d{2}-\\d{2}|${MONTHS}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}|\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTHS}\\.?,?\\s+\\d{4}|${MONTHS}\\.?\\s+\\d{4})`

function findStatedDate(content: string): Date | null {
  const labelled = new RegExp(
    `\\b(?:last\\s+)?(?:updated|modified|reviewed|published|posted|revised)(?:\\s+on)?\\s*[:\\-–]?\\s*(${DATE_TEXT})`,
    "gi"
  )
  let best: Date | null = null
  let match: RegExpExecArray | null
  while ((match = labelled.exec(content)) !== null) {
    const date = parseDate(/^\w+\.?\s+\d{4}$/.test(match[1]) ? `1 ${match[1]}` : match[1])
    if (date && (!best || date > best)) best = date
  }
  return best
}

function scoreFreshness(content: string, meta: PageMeta, now: Date) {
  const currentYear = now.getFullYear()
  const metaDate = parseDate(meta.modifiedDate) || parseDate(meta.publishedDate)
  const statedDate = findStatedDate(content)
  const explicit = [metaDate, statedDate].filter((d): d is Date => d !== null && d.getTime() <= now.getTime() + 86400000 * 31)
  const newest = explicit.sort((a, b) => b.getTime() - a.getTime())[0] || null

  const years = (content.match(/\b(?:19[9]\d|20\d{2})\b/g) || []).map(Number).filter((y) => y <= currentYear)
  const mostRecentYear = years.length ? Math.max(...years) : null

  if (newest) {
    const ageMonths = (now.getTime() - newest.getTime()) / (1000 * 60 * 60 * 24 * 30.4)
    const score = ageMonths <= 6 ? 100 : ageMonths <= 12 ? 85 : ageMonths <= 24 ? 65 : ageMonths <= 36 ? 45 : 25
    return {
      score,
      why: `Dated ${ymd(newest)} (about ${Math.max(0, round(ageMonths))} months old).`,
      details: { source: metaDate ? "page metadata" : "date stated in text", date: ymd(newest), ageMonths: round(ageMonths), mostRecentYear },
    }
  }
  if (mostRecentYear) {
    const gap = currentYear - mostRecentYear
    const score = gap <= 0 ? 80 : gap === 1 ? 65 : gap === 2 ? 45 : 30
    return {
      score,
      why: `No publish/update date found; the most recent year mentioned is ${mostRecentYear}.`,
      details: { source: "years mentioned in text", date: null, ageMonths: null, mostRecentYear },
    }
  }
  return {
    score: 20,
    why: "No date found. AI engines favour content that shows when it was published or updated.",
    details: { source: "none", date: null, ageMonths: null, mostRecentYear: null },
  }
}

const REFERENCE_HEADING =
  /^(?:#{1,6}\s*)?(?:references|see also|external links|notes(?: and references)?|further reading|bibliography|sources|citations|footnotes|works cited)\s*(?:\[\s*edit\s*\])?\s*:?\s*$/gim

/** Splits off a reference-style section that starts in the second half of the page. */
export function splitReferenceSection(content: string): { body: string; referenceItems: number } {
  REFERENCE_HEADING.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = REFERENCE_HEADING.exec(content)) !== null) {
    if (match.index >= content.length * 0.4) {
      const refs = content.slice(match.index)
      const referenceItems = refs
        .split("\n")
        .slice(1)
        .filter((line) => !new RegExp(REFERENCE_HEADING.source, "i").test(line.trim()) && wordCount(line) >= 3).length
      REFERENCE_HEADING.lastIndex = 0
      return { body: content.slice(0, match.index).trim(), referenceItems }
    }
  }
  return { body: content, referenceItems: 0 }
}

// ---------------------------------------------------------------------------
// Legacy v1 scores (kept so v1 and v2 can be compared in the research)
// ---------------------------------------------------------------------------

function legacyScores(content: string): LegacyScores {
  const words = content.split(/\s+/).filter((w) => w.trim() !== "").length
  const sentences = content.split(/[.!?]+/).filter((s) => s.trim() !== "").length
  const paragraphs = content.split("\n").filter((p) => p.trim() !== "").length
  const distinctTerms = new Set(contentStems(content)).size
  const keywords = Math.min(5, distinctTerms) // v1 always took the top 5 TF-IDF terms
  const faqCount = (content.match(/\?/g) || []).length
  const h1 = (content.match(/^# /gm) || []).length
  const h2 = (content.match(/^## /gm) || []).length
  const h3 = (content.match(/^### /gm) || []).length
  const bullets = (content.match(/^[-*] /gm) || []).length
  const avgSentenceLength = sentences > 0 ? words / sentences : words

  const clarityScore = Math.max(20, Math.min(100, round(100 - Math.max(0, avgSentenceLength - 14) * 3 + (paragraphs > 1 ? 8 : 0))))
  const semanticScore = Math.min(100, round(keywords * 12 + (words > 150 ? 20 : 0) + (h2 > 0 ? 10 : 0) + (faqCount > 0 ? 10 : 0)))
  const structureScore = (faqCount > 0 ? 30 : 0) + (h1 > 0 ? 20 : 0) + (h2 > 0 ? 20 : 0) + (h3 > 0 ? 10 : 0) + (bullets > 2 ? 20 : 0)
  const geoScore = Math.min(100, round(clarityScore * 0.35 + semanticScore * 0.25 + structureScore * 0.3 + (faqCount > 0 ? 10 : 0)))
  return { clarityScore, semanticScore, structureScore, geoScore }
}

// ---------------------------------------------------------------------------
// Main entry point
// ---------------------------------------------------------------------------

export function analyzeGeo(input: { content: string; query?: string | null; meta?: PageMeta; now?: Date }): GeoAnalysis {
  const fullContent = input.content.replace(/\r\n/g, "\n").trim()
  // A trailing "References / See also / External links" section is a list of sources, not page content.
  // It is left out of every measurement except the citation count.
  const { body: content, referenceItems } = splitReferenceSection(fullContent)
  const query = (input.query || "").trim()
  const meta = input.meta || {}
  const now = input.now || new Date()

  const sentences = splitSentences(content)
  const allWords = tokenize(content)
  const words = wordCount(content)
  const blocks = analyzeLines(content)
  const proseSentences = sentences.filter((s) => wordCount(s) >= 3)
  const sentenceCount = Math.max(1, proseSentences.length)
  const proseWordCount = proseSentences.reduce((sum, s) => sum + wordCount(s), 0) || words
  const avgSentenceLength = proseWordCount / sentenceCount
  const syllables = proseSentences
    .flatMap((s) => s.split(/\s+/))
    .reduce((sum, w) => sum + countSyllables(w), 0)
  const flesch = 206.835 - 1.015 * avgSentenceLength - 84.6 * (syllables / Math.max(1, proseWordCount))

  const stems = contentStems(content)
  const stemCounts = new Map<string, number>()
  const surface = new Map<string, Map<string, number>>()
  for (const token of tokenize(content)) {
    if (STOPWORDS.has(token) || /^\d+$/.test(token) || token.length <= 2) continue
    const s = stem(token)
    stemCounts.set(s, (stemCounts.get(s) || 0) + 1)
    const forms = surface.get(s) || new Map<string, number>()
    forms.set(token, (forms.get(token) || 0) + 1)
    surface.set(s, forms)
  }
  const rankedStems = [...stemCounts.entries()].sort((a, b) => b[1] - a[1])
  const keywords = rankedStems.slice(0, 8).map(([s]) => {
    const forms = [...(surface.get(s) || new Map()).entries()].sort((a, b) => b[1] - a[1])
    return forms[0]?.[0] || s
  })

  // ---- 1. Evidence ----------------------------------------------------------
  const { statistics, statSentences } = countStatistics(sentences, now.getFullYear())
  const { quotations, attributed } = countQuotations(content)
  const inlineCites = countCitations(content)
  const cites = { ...inlineCites, citations: inlineCites.citations + Math.min(referenceItems, 50) }
  const per = (n: number) => Math.max(1, Math.round(words / n)) // targets scale with length
  const statPart = ratio(statSentences / sentenceCount, 0.15) // ~1 in 7 sentences carries a number
  const quotePart = ratio(quotations, per(500)) // ~1 quote per 500 words
  const citePart = ratio(cites.citations, Math.max(2, per(400))) // 2+ sources, ~1 per 400 words
  const evidenceScore = round(100 * (0.35 * statPart + 0.35 * quotePart + 0.3 * citePart))

  // ---- 2. Relevance (only with a target question) ---------------------------
  let relevanceScore: number | null = null
  let relevanceWhy = "Not measured — add the search question this page should answer."
  let relevanceDetails: GeoFactor["details"] = { query: query || null }
  const queryStems = [...new Set(contentStems(query))]
  if (queryStems.length) {
    const stemSet = new Set(stems)
    const first100 = new Set(contentStems(content.split(/\s+/).slice(0, 100).join(" ")))
    const headingStems = new Set(contentStems(blocks.lines.filter((l) => l.kind === "heading" || l.kind === "question").map((l) => l.text).join(" ")))
    const covered = queryStems.filter((s) => stemSet.has(s))
    const early = queryStems.filter((s) => first100.has(s) || headingStems.has(s))
    const bestSentence = Math.max(
      0,
      ...sentences.map((s) => {
        const set = new Set(contentStems(s))
        return queryStems.filter((q) => set.has(q)).length / queryStems.length
      })
    )
    const normalise = (t: string) => t.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim()
    const phrase = normalise(content).includes(normalise(query).replace(/^(what|how|why|when|where|who|which|is|are|can|does|do)\s+/, ""))
    const coverage = covered.length / queryStems.length
    relevanceScore = round(100 * (0.4 * coverage + 0.25 * (early.length / queryStems.length) + 0.25 * bestSentence + 0.1 * (phrase ? 1 : 0)))
    const queryWords = new Map<string, string>()
    for (const token of tokenize(query)) if (!STOPWORDS.has(token) && token.length > 2) queryWords.set(stem(token), token)
    const missing = queryStems.filter((s) => !stemSet.has(s)).map((s) => queryWords.get(s) || s)
    relevanceWhy = `Covers ${covered.length}/${queryStems.length} key terms of the question${missing.length ? ` (missing: ${missing.join(", ")})` : ""}.`
    relevanceDetails = {
      query,
      termsCovered: covered.length,
      termsTotal: queryStems.length,
      termsEarly: early.length,
      bestSentenceCoverage: Math.round(bestSentence * 100) / 100,
      exactPhrase: phrase,
      missingTerms: missing.join(", ") || null,
    }
  }

  // ---- 3. Trust & tone ------------------------------------------------------
  const hedges =
    content.match(/\b(might|maybe|perhaps|possibly|probably|arguably|somewhat|seemingly|supposedly|presumably|i think|i guess|i believe|not sure|it seems|appears to|could be|may be|kind of|sort of)\b/gi) || []
  const hype =
    content.match(/\b(best ever|amazing|revolutionary|game[- ]chang(?:er|ing)|guaranteed (?:results|success|rankings?|traffic|income)|incredible|unbelievable|world[- ]class|ultimate|miracle|shocking|must[- ]have|act now|limited time|mind[- ]blowing|insane|100% free|secret (?:trick|formula))\b/gi) || []
  // Brand names such as "Yahoo!" are not exclamations.
  const exclamations = (content.replace(/\b(?:Yahoo|Jeopardy|Joomla|Wham|Panic! at the Disco)!/gi, "").match(/!/g) || []).length
  const per100 = (n: number) => (n / Math.max(1, words)) * 100
  const topStem = rankedStems[0]
  const topDensity = topStem ? topStem[1] / Math.max(1, allWords.length) : 0
  const stuffing = words >= 150 && topDensity > 0.045
  let trustScore = 90
  trustScore -= Math.min(35, Math.max(0, per100(hedges.length) - 0.5) * 12)
  trustScore -= Math.min(30, per100(hype.length) * 15)
  trustScore -= Math.min(15, per100(exclamations) * 5)
  if (stuffing) trustScore -= 20
  if (cites.citations > 0) trustScore += 10
  trustScore = round(clamp(trustScore))
  const trustIssues: string[] = []
  if (per100(hedges.length) > 0.5) trustIssues.push(`${hedges.length} hedging words`)
  if (hype.length) trustIssues.push(`${hype.length} hype phrases`)
  if (exclamations > 1) trustIssues.push(`${exclamations} exclamation marks`)
  if (stuffing) trustIssues.push(`possible keyword stuffing ("${keywords[0]}" is ${(topDensity * 100).toFixed(1)}% of words)`)

  // ---- 4. Freshness ---------------------------------------------------------
  const fresh = scoreFreshness(content, meta, now)

  // ---- 5. Completeness ------------------------------------------------------
  const lengthScore = words < 150 ? 20 : words < 300 ? 50 : words < 600 ? 75 : words <= 2500 ? 100 : 90
  const hasDefinition = DEFINITION.test(content)
  const hasExample = /\b(?:for example|for instance|e\.g\.|such as|example:|case study)\b/i.test(content)
  const hasSteps = blocks.orderedItems >= 3 || /\b(?:step \d|first,|second,|finally,|next,)\b/i.test(content)
  const hasComparison = /\b(?:vs\.?|versus|compared (?:to|with)|unlike|whereas|pros and cons|advantages|disadvantages|better than|worse than)\b/i.test(content)
  const elements = [hasDefinition, hasExample, hasSteps, hasComparison].filter(Boolean).length
  const completenessScore = round(0.5 * lengthScore + 12.5 * elements)

  // ---- 6. Readability -------------------------------------------------------
  const fleschPart = clamp(((flesch - 10) / 60) * 100) // FRE 70+ → 100, FRE 10 → 0
  const avgParagraphWords = blocks.paragraphs.length
    ? blocks.paragraphs.reduce((sum, p) => sum + p.words, 0) / blocks.paragraphs.length
    : words
  const paragraphPart = avgParagraphWords <= 120 ? 100 : avgParagraphWords <= 200 ? 60 : 30
  const readabilityScore = round(0.8 * fleschPart + 0.2 * paragraphPart)

  // ---- 7. Structure ---------------------------------------------------------
  const headingTotal = blocks.h1 + blocks.h2 + blocks.h3 + blocks.plainHeadings
  const firstProse = blocks.lines.find((l) => l.kind === "prose" && l.words >= 8)
  const leadIsEarly = firstProse ? content.indexOf(firstProse.text) <= Math.max(400, content.length * 0.15) : false
  const leadAnswers =
    !!firstProse &&
    leadIsEarly &&
    firstProse.words <= 90 &&
    (queryStems.length
      ? queryStems.filter((q) => new Set(contentStems(firstProse.text)).has(q)).length / queryStems.length >= 0.6
      : DEFINITION.test(firstProse.text) || /\b(?:helps|lets|allows)\b/i.test(firstProse.text))
  const structureScore =
    (headingTotal >= 1 ? 30 : 0) +
    (headingTotal >= 3 ? 10 : 0) +
    (blocks.listItems >= 3 ? 20 : 0) +
    (blocks.faqPairs >= 2 || (blocks.hasFaqSection && blocks.faqPairs >= 1) ? 20 : blocks.faqPairs === 1 ? 10 : 0) +
    (leadAnswers ? 20 : 0)

  // ---- Combine --------------------------------------------------------------
  const raw: Array<Omit<GeoFactor, "effectiveWeight">> = [
    {
      key: "evidence",
      label: FACTOR_LABELS.evidence,
      score: evidenceScore,
      weight: FACTOR_WEIGHTS.evidence,
      why: `${statistics} statistics, ${quotations} quotations, ${cites.citations} source citations.`,
      details: { statistics, statSentences, quotations, attributedQuotes: attributed, citations: cites.citations, links: cites.urls, references: cites.bracketRefs + cites.authorYear, sourcePhrases: cites.sourcePhrases },
    },
    { key: "relevance", label: FACTOR_LABELS.relevance, score: relevanceScore, weight: FACTOR_WEIGHTS.relevance, why: relevanceWhy, details: relevanceDetails },
    {
      key: "trust",
      label: FACTOR_LABELS.trust,
      score: trustScore,
      weight: FACTOR_WEIGHTS.trust,
      why: trustIssues.length ? `Lowered by ${trustIssues.join(", ")}.` : "Confident, non-promotional tone.",
      details: { hedges: hedges.length, hype: hype.length, exclamations, keywordStuffing: stuffing, topKeywordDensity: Math.round(topDensity * 1000) / 10 },
    },
    { key: "freshness", label: FACTOR_LABELS.freshness, score: fresh.score, weight: FACTOR_WEIGHTS.freshness, why: fresh.why, details: fresh.details },
    {
      key: "completeness",
      label: FACTOR_LABELS.completeness,
      score: completenessScore,
      weight: FACTOR_WEIGHTS.completeness,
      why: `${words} words; ${elements}/4 of definition, example, steps, comparison.`,
      details: { words, hasDefinition, hasExample, hasSteps, hasComparison },
    },
    {
      key: "readability",
      label: FACTOR_LABELS.readability,
      score: readabilityScore,
      weight: FACTOR_WEIGHTS.readability,
      why: `Flesch Reading Ease ${round(flesch)}; average sentence ${avgSentenceLength.toFixed(1)} words.`,
      details: { fleschReadingEase: round(flesch), avgSentenceLength: Math.round(avgSentenceLength * 10) / 10, avgParagraphWords: round(avgParagraphWords) },
    },
    {
      key: "structure",
      label: FACTOR_LABELS.structure,
      score: structureScore,
      weight: FACTOR_WEIGHTS.structure,
      why: `${headingTotal} headings, ${blocks.listItems} list items, ${blocks.faqPairs} Q&A pairs${leadAnswers ? ", answer-first opening" : ""}.`,
      details: { headings: headingTotal, listItems: blocks.listItems, faqPairs: blocks.faqPairs, hasFaqSection: blocks.hasFaqSection, answerFirst: leadAnswers },
    },
  ]
  const measuredWeight = raw.filter((f) => f.score !== null).reduce((sum, f) => sum + f.weight, 0)
  const factors: GeoFactor[] = raw.map((f) => ({
    ...f,
    effectiveWeight: f.score === null ? 0 : Math.round((f.weight / measuredWeight) * 1000) / 10,
  }))
  const geoScore = round(factors.reduce((sum, f) => sum + (f.score === null ? 0 : (f.score * f.weight) / measuredWeight), 0))
  const grade = geoScore >= 80 ? "Strong" : geoScore >= 60 ? "Good" : geoScore >= 40 ? "Needs work" : "Weak"

  // ---- Suggestions, most valuable first --------------------------------------
  const tips: Array<{ gain: number; text: string }> = []
  const add = (key: FactorKey, text: string) => {
    const f = factors.find((x) => x.key === key)
    const gain = f && f.score !== null ? (100 - f.score) * f.weight : FACTOR_WEIGHTS[key] * 60
    tips.push({ gain, text })
  }
  if (statPart < 1) add("evidence", "Add concrete numbers (percentages, counts, prices, dates of studies). Statistics were one of the strongest visibility boosts in GEO research.")
  if (quotePart < 1) add("evidence", "Quote a named expert or official source (in quotation marks, with who said it). Quotations gave the biggest visibility lift in the original GEO study.")
  if (citePart < 1) add("evidence", "Cite your sources: link to studies or reports, or say \"according to …\". Cited sources make claims easier for AI engines to trust and reuse.")
  if (relevanceScore === null) add("relevance", "Enter the search question this page should rank for to measure relevance — it is a gatekeeper factor for being cited.")
  else if (relevanceScore < 70) add("relevance", `Answer the target question directly${relevanceDetails.missingTerms ? ` and use its key terms (${relevanceDetails.missingTerms})` : ""}, ideally in the first paragraph.`)
  if (fresh.score < 80) add("freshness", "Show a clear \"Published\" or \"Last updated\" date and refresh outdated facts.")
  if (stuffing) add("trust", `Reduce repetition of "${keywords[0]}" — keyword stuffing lowered visibility in GEO research.`)
  if (hedges.length && per100(hedges.length) > 0.5) add("trust", "State well-supported facts confidently; reduce hedging words such as \"might\", \"perhaps\", \"possibly\".")
  if (hype.length || exclamations > 1) add("trust", "Remove promotional hype and exclamation marks — neutral, factual wording is cited more.")
  if (!hasDefinition) add("completeness", "Define the main topic in one plain sentence (\"X is …\").")
  if (!hasExample) add("completeness", "Add a concrete example (\"For example, …\").")
  if (!hasComparison) add("completeness", "Compare options or alternatives (pros/cons, X vs Y) — comparisons help on decision-style questions.")
  if (words < 300) add("completeness", "Expand the content: pages under ~300 words rarely cover a topic completely.")
  if (fleschPart < 60) add("readability", "Use shorter sentences and simpler words to improve readability.")
  if (!leadAnswers) add("structure", "Open with a 1–2 sentence direct answer before the details.")
  if (blocks.faqPairs === 1) add("structure", "Add more Q&A pairs to your FAQ (aim for 2–5 real questions, each followed by a direct answer).")
  else if (blocks.faqPairs === 0) add("structure", "Add a short FAQ: real questions as headings, each followed by a direct answer.")
  if (headingTotal < 3) add("structure", "Break the page into sections with descriptive headings.")
  const suggestions = tips.sort((a, b) => b.gain - a.gain).map((t) => t.text).slice(0, 8)
  if (!suggestions.length) suggestions.push("Strong GEO profile. Keep facts, sources and the update date current.")

  const proseText = blocks.lines.filter((l) => l.kind === "prose" && l.words >= 5).map((l) => l.text).join(" ")
  const summarySentences = splitSentences(proseText).filter((s) => wordCount(s) >= 5).slice(0, 2)
  const summary = summarySentences.join(" ").replace(/\s+/g, " ").trim()

  return {
    version: 2,
    geoScore,
    grade,
    factors,
    legacy: legacyScores(fullContent),
    metrics: {
      words,
      characters: content.length,
      sentences: sentences.length,
      paragraphs: blocks.paragraphs.length,
      avgSentenceLength: Math.round(avgSentenceLength * 10) / 10,
      fleschReadingEase: round(flesch),
      h1: blocks.h1,
      h2: blocks.h2,
      h3: blocks.h3,
      plainHeadings: blocks.plainHeadings,
      listItems: blocks.listItems,
      faqPairs: blocks.faqPairs,
      hasFaqSection: blocks.hasFaqSection,
      statistics,
      quotations,
      citations: cites.citations,
    },
    keywords,
    summary,
    suggestions,
  }
}
