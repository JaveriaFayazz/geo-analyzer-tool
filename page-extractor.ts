/**
 * Webpage extraction for the GEO Analyzer.
 *
 * 1. Downloads the page (with a browser-like User-Agent and a timeout).
 * 2. Reads publish / update dates from the page's metadata before anything is removed.
 * 3. Uses Mozilla Readability (the engine behind Firefox Reader View) to keep only the main
 *    article — no menus, sidebars, ads or comments.
 * 4. Falls back to a simpler tag-stripping extractor if Readability is not installed or
 *    cannot find an article (e.g. a homepage or a product listing).
 *
 * Install once:  npm install @mozilla/readability jsdom
 */
import type { PageMeta } from "./geo-scoring.ts"

export type ExtractionMethod = "readability" | "basic"

export type ExtractedPage = {
  text: string
  meta: PageMeta
  title: string
  method: ExtractionMethod
  finalUrl: string
}

const MAX_HTML_BYTES = 3_000_000
const FETCH_TIMEOUT_MS = 15_000
const MIN_ARTICLE_WORDS = 80

/** Converts HTML to plain text, keeping headings as #/##/### and list items as "- " so the scorer can see structure. */
export function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<(nav|footer|aside)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/\s+/g, " ") // line breaks inside the HTML source are not real line breaks
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, "\n# $1\n")
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, "\n## $1\n")
    .replace(/<h[3-6][^>]*>([\s\S]*?)<\/h[3-6]>/gi, "\n### $1\n")
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, "\n- $1\n")
    .replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, "\n$1\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|section|article|header|main|tr|table|figure|figcaption|pre|dd|dt|ul|ol)>/gi, "\n")
    .replace(/<\/?(a|span|b|i|em|strong|u|s|sup|sub|small|abbr|cite|code|mark|wbr|font|time|q)\b[^>]*>/gi, "") // inline tags: no gap
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;|&#34;/gi, "\"")
    .replace(/&#39;|&apos;|&#8217;|&rsquo;/gi, "'")
    .replace(/&#8220;|&ldquo;/gi, "“")
    .replace(/&#8221;|&rdquo;/gi, "”")
    .replace(/&#8211;|&ndash;/gi, "–")
    .replace(/&#8212;|&mdash;/gi, "—")
    .replace(/&#(\d+);/g, (_m, code: string) => {
      const n = Number(code)
      return n > 31 && n < 0x10ffff ? String.fromCodePoint(n) : " "
    })
    .replace(/\[\s*edit\s*\]/gi, "") // Wikipedia "[edit]" links
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/^(#{1,3}|-) +/gm, "$1 ")
    .replace(/ +\n/g, "\n")
    .replace(/\n\s+/g, "\n")
    .replace(/^(#{1,3}|-)\s*$/gm, "") // empty headings / bullets left after stripping
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

export function findMetaDate(html: string, names: string[]): string | null {
  for (const name of names) {
    const patterns = [
      new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${name}["'][^>]*content=["']([^"']+)["']`, "i"),
      new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name|itemprop)=["']${name}["']`, "i"),
      new RegExp(`"${name}"\\s*:\\s*"([^"]+)"`, "i"), // JSON-LD structured data
    ]
    for (const pattern of patterns) {
      const match = html.match(pattern)
      if (match?.[1]) return match[1]
    }
  }
  const time = html.match(/<time[^>]+datetime=["']([^"']+)["']/i)
  return time?.[1] ?? null
}

function findTitle(html: string): string {
  const og = html.match(/<meta[^>]+property=["']og:title["'][^>]*content=(["'])(.*?)\1/i)
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  return htmlToText(og?.[2] || title?.[1] || "").replace(/\s+/g, " ").trim()
}

const wordCount = (text: string) => text.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length

type ReadabilityArticle = { title?: string | null; content?: string | null; publishedTime?: string | null }

/** Runs Mozilla Readability through jsdom. Returns null if the packages are missing or no article is found. */
export async function readabilityExtract(html: string, url: string): Promise<ReadabilityArticle | null> {
  try {
    // Loaded on demand so the server still starts (with basic extraction) if the packages are not installed.
    const jsdomModule = (await import("jsdom")) as unknown as {
      JSDOM: new (html: string, options: Record<string, unknown>) => { window: { document: unknown; close: () => void } }
      VirtualConsole: new () => unknown
    }
    const readabilityModule = (await import("@mozilla/readability")) as unknown as {
      Readability: new (doc: unknown, options?: Record<string, unknown>) => { parse: () => ReadabilityArticle | null }
    }
    // A silent console stops jsdom printing CSS warnings; scripts are never executed.
    const dom = new jsdomModule.JSDOM(html, { url, virtualConsole: new jsdomModule.VirtualConsole() })
    try {
      return new readabilityModule.Readability(dom.window.document, { charThreshold: 300 }).parse()
    } finally {
      dom.window.close()
    }
  } catch (err) {
    const code = (err as { code?: string })?.code
    if (code === "ERR_MODULE_NOT_FOUND" || code === "MODULE_NOT_FOUND") {
      console.warn("Readability not installed — using basic extraction. Run: npm install @mozilla/readability jsdom")
    } else {
      console.warn("Readability extraction failed, using basic extraction:", err instanceof Error ? err.message : err)
    }
    return null
  }
}

/** Turns Readability's article into scorer-friendly text, adding the title as an H1 when the article has none. */
export function articleToText(article: ReadabilityArticle, fallbackTitle: string): { text: string; title: string } {
  const title = (article.title || fallbackTitle || "").replace(/\s+/g, " ").trim()
  let text = htmlToText(article.content || "")
  if (title && !/^# /m.test(text)) text = `# ${title}\n${text}`
  return { text, title }
}

export async function extractPageFromUrl(rawUrl: string): Promise<ExtractedPage> {
  let pageUrl: URL
  try {
    pageUrl = new URL(rawUrl)
  } catch {
    throw new Error("Enter a valid webpage URL (starting with https://).")
  }
  if (!["http:", "https:"].includes(pageUrl.protocol)) {
    throw new Error("Only HTTP and HTTPS webpage links are supported.")
  }

  let response: Response
  try {
    response = await fetch(pageUrl, {
      redirect: "follow",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 GEOAnalyzer/2.0",
        Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
    })
  } catch (err) {
    const timedOut = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")
    throw new Error(timedOut ? "The website took too long to respond." : "Could not reach that website. Check the link and your internet connection.")
  }

  if (response.status === 403 || response.status === 401 || response.status === 429) {
    throw new Error(`This website blocks automated reading (status ${response.status}). Copy the article text and paste it instead.`)
  }
  if (!response.ok) {
    throw new Error(`Could not fetch webpage. Status ${response.status}.`)
  }
  const contentType = response.headers.get("content-type") || ""
  if (contentType && !/html|xml/i.test(contentType)) {
    throw new Error(`That link is not a webpage (it is ${contentType.split(";")[0]}). PDFs and files are not supported yet.`)
  }

  const html = (await response.text()).slice(0, MAX_HTML_BYTES)
  const finalUrl = response.url || pageUrl.toString()
  const meta: PageMeta = {
    modifiedDate: findMetaDate(html, ["article:modified_time", "og:updated_time", "dateModified", "last-modified"]),
    publishedDate: findMetaDate(html, ["article:published_time", "datePublished", "pubdate"]),
  }
  const pageTitle = findTitle(html)

  const article = await readabilityExtract(html, finalUrl)
  if (article?.content) {
    const { text, title } = articleToText(article, pageTitle)
    if (wordCount(text) >= MIN_ARTICLE_WORDS) {
      if (!meta.publishedDate && article.publishedTime) meta.publishedDate = article.publishedTime
      return { text, meta, title, method: "readability", finalUrl }
    }
  }

  const text = htmlToText(html.replace(/<head[\s\S]*?<\/head>/i, " "))
  if (wordCount(text) < 30) {
    throw new Error(
      "Very little text was found on that page. It may be built with JavaScript or need a login. Copy the article text and paste it instead."
    )
  }
  return { text, meta, title: pageTitle, method: "basic", finalUrl }
}
