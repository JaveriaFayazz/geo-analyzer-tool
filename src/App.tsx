import { useEffect, useMemo, useState, type ComponentProps, type ComponentType, type FormEvent, type ReactNode } from "react"
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileText,
  Gauge,
  HelpCircle,
  ListChecks,
  Link2,
  MessageCircleQuestion,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Trash2,
  UserRound,
} from "lucide-react"
import {
  BrowserRouter,
  Link,
  Navigate,
  Outlet,
  Route,
  Routes,
  useNavigate,
} from "react-router-dom"

import { AppSidebar } from "@/components/app-sidebar"
import { analyzeContent, deleteReport, getReports, login, resetPassword, signup, updateProfile, type AnalyzeResult, type GeoFactor, type Report } from "@/lib/api"
import { AuthProvider, useAuth } from "@/lib/auth"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { Textarea } from "@/components/ui/textarea"
import { TooltipProvider } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

const analysisSteps = [
  "Preparing input",
  "Sending content to analyzer",
  "Checking evidence, relevance, freshness, trust, and structure",
  "Saving report",
  "Analysis complete",
]

type ParsedReport = Report & {
  keywordsList: string[]
  suggestionsList: string[]
}

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route element={<GuestOnlyRoute />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          </Route>
          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<DashboardLayout />}>
              <Route index element={<DashboardHome />} />
              <Route path="analyze" element={<AnalyzePage />} />
              <Route path="reports" element={<ReportsPage />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}

function ProtectedRoute() {
  const { isAuthenticated } = useAuth()

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  return <Outlet />
}

function GuestOnlyRoute() {
  const { isAuthenticated } = useAuth()

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />
  }

  return <Outlet />
}

function LandingPage() {
  const { isAuthenticated, user } = useAuth()
  const navigate = useNavigate()
  useLandingMotion()
  const features = [
    {
      title: "AI answer readiness",
      description: "Check whether the page gives clear, concise answers that AI search engines can reuse.",
      icon: Sparkles,
    },
    {
      title: "Semantic structure",
      description: "Review headings, paragraphs, bullets, FAQs, and content hierarchy in one pass.",
      icon: BarChart3,
    },
    {
      title: "Optimization history",
      description: "Save reports so creators and marketers can track improvements over time.",
      icon: FileText,
    },
  ]
  const steps = [
    {
      title: "Paste or prepare content",
      description: "Start with page copy, article text, landing page sections, or a future URL extraction flow.",
      icon: Link2,
    },
    {
      title: "Analyze GEO signals",
      description: "Score clarity, relevance, heading structure, FAQ readiness, readability, and keywords.",
      icon: Gauge,
    },
    {
      title: "Act on recommendations",
      description: "Use the score breakdown and report history to improve visibility in AI-driven search.",
      icon: Target,
    },
  ]
  const faqs = [
    {
      question: "What does GEO mean?",
      answer: "Generative Engine Optimization focuses on making content easier for AI answer engines to understand, summarize, and recommend.",
    },
    {
      question: "Does this replace SEO?",
      answer: "No. It extends SEO by checking content clarity, answer structure, FAQ readiness, and signals that matter in AI-generated results.",
    },
  ]

  return (
    <main className="min-h-screen overflow-hidden bg-[#fbfaff] text-foreground">
      <div className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-[520px] bg-[radial-gradient(circle_at_35%_10%,rgba(124,58,237,0.18),transparent_38%),radial-gradient(circle_at_70%_0%,rgba(14,165,233,0.12),transparent_34%)]" />

      <header className="sticky top-0 z-20 px-4 py-4 backdrop-blur-xl">
        <nav className="mx-auto flex max-w-6xl items-center justify-between rounded-full border border-black/5 bg-white/80 px-4 py-3 shadow-[0_18px_80px_rgba(67,56,202,0.10)]">
          <Link to="/" className="flex items-center gap-2 text-sm font-semibold tracking-tight text-[#15111f]">
            <span className="grid size-8 place-items-center rounded-full bg-primary text-primary-foreground">
              <Sparkles className="size-4" />
            </span>
            GEO Analyzer
          </Link>
          <div className="hidden items-center gap-7 text-sm text-muted-foreground md:flex">
            <a href="#features" className="hover:text-foreground">
              Features
            </a>
            <a href="#steps" className="hover:text-foreground">
              Workflow
            </a>
            <a href="#faq" className="hover:text-foreground">
              FAQ
            </a>
            <a href="#about" className="hover:text-foreground">
              About
            </a>
          </div>
          <div className="flex items-center gap-2">
            {isAuthenticated ? (
              <Button className="rounded-full" onClick={() => navigate("/dashboard")}>
                Dashboard
                <ArrowRight className="size-4" />
              </Button>
            ) : (
              <>
                <Button className="hidden rounded-full sm:inline-flex" variant="ghost" onClick={() => navigate("/login")}>
                  Login
                </Button>
                <Button className="rounded-full" onClick={() => navigate("/signup")}>
                  Sign Up
                </Button>
              </>
            )}
          </div>
        </nav>
      </header>

      <section className="mx-auto grid max-w-6xl gap-12 px-4 pb-24 pt-16 md:pt-24 lg:grid-cols-[0.92fr_1.08fr] lg:items-center">
        <div className="t-stagger max-w-2xl">
          <p className="t-stagger-line t-stagger-line--1 mb-5 text-xs font-semibold uppercase tracking-[0.22em] text-primary">
            Generative Engine Optimization
          </p>
          <h1 className="t-stagger-line t-stagger-line--2 text-5xl font-semibold leading-[1.02] tracking-tight text-[#111827] md:text-7xl">
            Make web content ready for AI search results.
          </h1>
          <p className="t-stagger-line t-stagger-line--3 mt-6 text-lg leading-8 text-muted-foreground">
            GEO Analyzer evaluates clarity, relevance, structure, and FAQ-style content so creators, marketers, and businesses can improve visibility in AI-driven search environments.
          </p>
          <div className="t-stagger-line t-stagger-line--4 mt-8 flex flex-wrap gap-3">
            <Button className="group h-12 rounded-full px-5" size="lg" onClick={() => navigate(isAuthenticated ? "/dashboard" : "/signup")}>
              {isAuthenticated ? `Go to Dashboard${user?.name ? `, ${user.name}` : ""}` : "Start Free Analysis"}
              <span className="ml-1 grid size-7 place-items-center rounded-full bg-white/15 transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:translate-x-1">
                <ArrowRight className="size-4" />
              </span>
            </Button>
            <Button className="h-12 rounded-full px-5" size="lg" variant="outline" onClick={() => document.getElementById("features")?.scrollIntoView()}>
              Explore Features
            </Button>
          </div>
          <div className="mt-8 flex flex-wrap gap-4 text-sm text-muted-foreground">
            {["Clarity scoring", "FAQ detection", "Saved reports"].map((item) => (
              <span key={item} className="inline-flex items-center gap-2">
                <CheckCircle2 className="size-4 text-primary" />
                {item}
              </span>
            ))}
          </div>
        </div>

        <div className="t-tilt">
          <div className="t-tilt-card rounded-[2rem] border border-black/5 bg-white/60 p-2 shadow-[0_24px_100px_rgba(67,56,202,0.16)]">
            <div className="overflow-hidden rounded-[calc(2rem-0.5rem)] border border-black/5 bg-[#111827] p-5 text-white">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-white/45">Live report</p>
                <h2 className="mt-1 text-2xl font-semibold">GEO Score Preview</h2>
              </div>
              <Badge className="bg-white text-[#111827]">82 / 100</Badge>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {[
                ["Clarity", "Excellent", "92%"],
                ["Structure", "Strong", "84%"],
                ["FAQ readiness", "Needs more", "58%"],
                ["Keywords", "Relevant", "5 found"],
              ].map(([label, value, meta]) => (
                <div key={label} className="rounded-3xl border border-white/10 bg-white/[0.06] p-4">
                  <p className="text-sm text-white/55">{label}</p>
                  <p className="mt-3 text-xl font-semibold">{value}</p>
                  <p className="mt-1 text-sm text-white/45">{meta}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 rounded-3xl border border-white/10 bg-white/[0.06] p-4">
              <p className="text-sm text-white/55">Suggested improvement</p>
              <p className="mt-2 text-sm leading-6 text-white/80">
                Add concise question-and-answer sections near high-intent topics so AI search tools can extract direct responses.
              </p>
            </div>
            </div>
            <div className="t-tilt-glare" />
          </div>
        </div>
      </section>

      <section className="t-stagger mx-auto max-w-6xl px-4 pb-20">
        <div className="grid gap-3 rounded-[2rem] border border-black/5 bg-white p-3 shadow-[0_18px_80px_rgba(15,23,42,0.06)] md:grid-cols-3">
          {[
            ["4", "Core GEO criteria"],
            ["100", "Point scoring model"],
            ["24/7", "Report history access"],
          ].map(([value, label], index) => (
            <div key={label} className={`t-stagger-line t-stagger-line--${index + 1} rounded-[1.5rem] bg-[#f7f4ff] px-6 py-5`}>
              <p className="text-3xl font-semibold text-[#111827]">{value}</p>
              <p className="mt-1 text-sm text-muted-foreground">{label}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="features" className="mx-auto max-w-6xl px-4 py-24">
        <div className="t-stagger mx-auto mb-12 max-w-2xl text-center">
          <p className="t-stagger-line t-stagger-line--1 mb-3 text-xs font-semibold uppercase tracking-[0.22em] text-primary">Features</p>
          <h2 className="t-stagger-line t-stagger-line--2 text-4xl font-semibold tracking-tight md:text-5xl">Everything needed to evaluate GEO readiness.</h2>
          <p className="t-stagger-line t-stagger-line--3 mt-4 text-muted-foreground">
            The analyzer turns page content into practical signals: readability, structure, questions, keywords, and score history.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {features.map((feature) => (
            <div key={feature.title} className="t-tilt">
              <Card className="t-tilt-card h-full border-black/5 shadow-[0_18px_80px_rgba(15,23,42,0.05)]">
                <CardHeader className="min-h-64 justify-between">
                <div className="grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary">
                  <feature.icon className="size-6" />
                </div>
                <div>
                <CardTitle>{feature.title}</CardTitle>
                  <CardDescription className="mt-2 leading-6">{feature.description}</CardDescription>
                </div>
                </CardHeader>
                <div className="t-tilt-glare" />
              </Card>
            </div>
          ))}
        </div>
      </section>

      <section id="steps" className="bg-white py-24">
        <div className="mx-auto max-w-6xl px-4">
          <div className="t-stagger mb-12 max-w-2xl">
            <p className="t-stagger-line t-stagger-line--1 mb-3 text-xs font-semibold uppercase tracking-[0.22em] text-primary">Workflow</p>
            <h2 className="t-stagger-line t-stagger-line--2 text-4xl font-semibold tracking-tight md:text-5xl">From raw content to AI-search insight.</h2>
          </div>
          <div className="grid gap-5 lg:grid-cols-3">
            {steps.map((step, index) => (
              <div key={step.title} className="t-tilt rounded-[2rem] bg-[#f8f5ff] p-2">
                <div className="t-tilt-card min-h-72 rounded-[calc(2rem-0.5rem)] bg-white p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
                  <div className="mb-8 flex items-center justify-between">
                    <Badge variant="secondary">0{index + 1}</Badge>
                    <step.icon className="size-6 text-primary" />
                  </div>
                  <h3 className="text-2xl font-semibold">{step.title}</h3>
                  <p className="mt-4 leading-7 text-muted-foreground">{step.description}</p>
                  <div className="t-tilt-glare" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="about" className="t-stagger mx-auto max-w-6xl px-4 py-24">
        <div className="grid gap-5 lg:grid-cols-[0.9fr_1.1fr]">
          <Card className="t-stagger-line t-stagger-line--1 border-black/5">
            <CardHeader>
              <ShieldCheck className="mb-4 size-10 text-primary" />
              <CardTitle className="text-3xl">Built for the next search shift.</CardTitle>
              <CardDescription className="mt-2 leading-7">
                GEO Analyzer helps content teams adapt to AI-generated search by evaluating whether content is clear, relevant, structured, and answerable.
              </CardDescription>
            </CardHeader>
          </Card>
          <Card id="faq" className="t-stagger-line t-stagger-line--2 border-black/5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-2xl">
                <HelpCircle className="size-6 text-primary" />
                Frequently asked questions
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {faqs.map((faq) => (
                <div key={faq.question} className="rounded-2xl bg-[#f8f5ff] p-4">
                  <h3 className="flex items-center gap-2 font-semibold">
                    <MessageCircleQuestion className="size-4 text-primary" />
                    {faq.question}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{faq.answer}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </section>

      <footer className="border-t bg-white px-4 py-8">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-4 text-sm text-muted-foreground md:flex-row md:items-center">
          <p>GEO Analyzer</p>
          <p>Clarity, structure, and relevance checks for AI-driven search.</p>
        </div>
      </footer>
    </main>
  )
}

function useLandingMotion() {
  useEffect(() => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)")
    const staggerBlocks = Array.from(document.querySelectorAll<HTMLElement>(".t-stagger"))
    const tiltBlocks = Array.from(document.querySelectorAll<HTMLElement>(".t-tilt"))
    const cleanupTilt: Array<() => void> = []

    if (reduce.matches) {
      staggerBlocks.forEach((block) => block.classList.add("is-shown"))
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.remove("is-hiding")
            entry.target.classList.remove("is-shown")
            void (entry.target as HTMLElement).offsetHeight
            entry.target.classList.add("is-shown")
            observer.unobserve(entry.target)
          }
        })
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.15 }
    )

    staggerBlocks.forEach((block) => observer.observe(block))

    tiltBlocks.forEach((tilt) => {
      const card = tilt.querySelector<HTMLElement>(".t-tilt-card")
      if (!card) {
        return
      }

      const tiltCard = card
      const maxTilt = 10

      function reset() {
        tilt.classList.remove("is-hover")
        tiltCard.classList.remove("is-tilting")
        tiltCard.style.setProperty("--tilt-rx", "0deg")
        tiltCard.style.setProperty("--tilt-ry", "0deg")
      }

      function track(event: PointerEvent) {
        if (reduce.matches) return
        const rect = tilt.getBoundingClientRect()
        const px = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
        const py = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height))
        tilt.classList.add("is-hover")
        tiltCard.classList.add("is-tilting")
        tiltCard.style.setProperty("--tilt-ry", ((px - 0.5) * maxTilt).toFixed(2) + "deg")
        tiltCard.style.setProperty("--tilt-rx", ((0.5 - py) * maxTilt).toFixed(2) + "deg")
        tiltCard.style.setProperty("--tilt-gx", (px * 100).toFixed(1) + "%")
        tiltCard.style.setProperty("--tilt-gy", (py * 100).toFixed(1) + "%")
      }

      function handlePointerDown(event: PointerEvent) {
        if (event.pointerType !== "mouse") {
          try {
            tilt.setPointerCapture(event.pointerId)
          } catch {
            // Pointer capture can fail if the event is already released.
          }
        }
      }

      function handlePointerLeave(event: PointerEvent) {
        if (event.pointerType === "mouse") reset()
      }

      tilt.addEventListener("pointerdown", handlePointerDown)
      tilt.addEventListener("pointermove", track)
      tilt.addEventListener("pointerup", reset)
      tilt.addEventListener("pointercancel", reset)
      tilt.addEventListener("pointerleave", handlePointerLeave)

      cleanupTilt.push(() => {
        tilt.removeEventListener("pointerdown", handlePointerDown)
        tilt.removeEventListener("pointermove", track)
        tilt.removeEventListener("pointerup", reset)
        tilt.removeEventListener("pointercancel", reset)
        tilt.removeEventListener("pointerleave", handlePointerLeave)
      })
    })

    return () => {
      observer.disconnect()
      cleanupTilt.forEach((cleanup) => cleanup())
    }
  }, [])
}

function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <main className="grid min-h-screen place-items-center bg-[#f8f5ff] px-5 py-10">
      <Card className="w-full max-w-md border-primary/10">
        <CardHeader className="text-center">
          <Link to="/" className="text-2xl font-semibold text-primary">
            GEO Analyzer
          </Link>
          <CardTitle className="text-3xl">{title}</CardTitle>
          <CardDescription>{subtitle}</CardDescription>
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
    </main>
  )
}

function LoginPage() {
  const { setSession } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [isLoading, setIsLoading] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError("")
    setIsLoading(true)

    try {
      const session = await login(email.trim(), password)
      setSession(session)
      navigate("/dashboard")
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Login failed. Please try again.")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <AuthShell title="Welcome Back" subtitle="Login to continue optimizing your content for AI search engines.">
      <form className="space-y-4" onSubmit={handleSubmit}>
        <Field id="email" label="Email Address">
          <Input id="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </Field>
        <Field id="password" label="Password">
          <PasswordInput id="password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        </Field>
        <div className="text-right">
          <Link to="/forgot-password" className="text-sm font-medium text-primary hover:underline">
            Forgot Password?
          </Link>
        </div>
        {error ? <ErrorAlert message={error} /> : null}
        <Button type="submit" className="w-full" disabled={isLoading}>
          {isLoading ? "Logging in..." : "Log In"}
        </Button>
        <p className="text-center text-sm text-muted-foreground">
          Don&apos;t have an account?{" "}
          <Link to="/signup" className="font-medium text-primary hover:underline">
            Sign Up
          </Link>
        </p>
      </form>
    </AuthShell>
  )
}

function SignupPage() {
  const { setSession } = useAuth()
  const navigate = useNavigate()
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [error, setError] = useState("")
  const [isLoading, setIsLoading] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError("")

    if (password !== confirmPassword) {
      setError("Passwords do not match.")
      return
    }

    setIsLoading(true)

    try {
      const session = await signup(name.trim(), email.trim(), password)
      setSession(session)
      navigate("/dashboard")
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Sign up failed. Please try again.")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <AuthShell title="Create Account" subtitle="Set up your GEO Analyzer workspace.">
      <form className="space-y-4" onSubmit={handleSubmit}>
        <Field id="name" label="Full Name">
          <Input id="name" value={name} onChange={(event) => setName(event.target.value)} required />
        </Field>
        <Field id="signup-email" label="Email Address">
          <Input id="signup-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </Field>
        <Field id="signup-password" label="Password">
          <PasswordInput id="signup-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        </Field>
        <Field id="confirm-password" label="Confirm Password">
          <PasswordInput id="confirm-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required />
        </Field>
        {error ? <ErrorAlert message={error} /> : null}
        <Button type="submit" className="w-full" disabled={isLoading}>
          {isLoading ? "Creating account..." : "Sign Up"}
        </Button>
        <p className="text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link to="/login" className="font-medium text-primary hover:underline">
            Login
          </Link>
        </p>
      </form>
    </AuthShell>
  )
}

function DashboardLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  function handleLogout() {
    logout()
    navigate("/login")
  }

  return (
    <TooltipProvider>
      <SidebarProvider>
        <AppSidebar userName={user?.name ?? "User"} onLogout={handleLogout} />
        <SidebarInset className="min-h-screen bg-[#f8f5ff]">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-background px-4 py-2.5 lg:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <SidebarTrigger className="size-8 rounded-full" />
              <div className="min-w-0">
                <p className="text-xs leading-4 text-muted-foreground">Welcome back</p>
                <h1 className="truncate text-xl font-semibold leading-6">{user?.name ?? "User"}</h1>
              </div>
            </div>
            <Badge variant="secondary" className="h-8 gap-2 rounded-full px-3">
              <UserRound className="size-3.5" />
              {user?.name ?? "Signed in"}
            </Badge>
          </header>
          <div className="p-5 lg:p-8">
            <Outlet />
          </div>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  )
}

function ForgotPasswordPage() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [error, setError] = useState("")
  const [status, setStatus] = useState("")
  const [isLoading, setIsLoading] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError("")
    setStatus("")

    if (password !== confirmPassword) {
      setError("Passwords do not match.")
      return
    }

    setIsLoading(true)

    try {
      const response = await resetPassword(email.trim(), password, confirmPassword)
      setStatus(response.message)
      setPassword("")
      setConfirmPassword("")
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Password reset failed. Please try again.")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <AuthShell title="Reset Password" subtitle="Enter your account email and choose a new password.">
      <form className="space-y-4" onSubmit={handleSubmit}>
        <Field id="reset-email" label="Email Address">
          <Input
            id="reset-email"
            type="email"
            placeholder="Enter your email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </Field>
        <Field id="reset-password" label="New Password">
          <PasswordInput
            id="reset-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            minLength={6}
            required
          />
        </Field>
        <Field id="reset-confirm-password" label="Confirm New Password">
          <PasswordInput
            id="reset-confirm-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            minLength={6}
            required
          />
        </Field>
        {error ? <ErrorAlert message={error} /> : null}
        {status ? (
          <Alert>
            <CheckCircle2 className="size-4" />
            <AlertTitle>Password updated</AlertTitle>
            <AlertDescription>{status}</AlertDescription>
          </Alert>
        ) : null}
        <Button className="w-full" type="submit" disabled={isLoading}>
          {isLoading ? "Updating password..." : "Reset Password"}
        </Button>
        <p className="text-center text-sm text-muted-foreground">
          Remembered your password?{" "}
          <Link to="/login" className="font-medium text-primary hover:underline">
            Log In
          </Link>
        </p>
      </form>
    </AuthShell>
  )
}

function useUserReports() {
  const { token, logout } = useAuth()
  const navigate = useNavigate()
  const [reports, setReports] = useState<Report[]>([])
  const [error, setError] = useState("")
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let isMounted = true

    async function loadReports() {
      if (!token) {
        logout()
        navigate("/login")
        return
      }

      setIsLoading(true)
      setError("")

      try {
        const data = await getReports(token)
        if (isMounted) {
          setReports(data)
        }
      } catch (caughtError) {
        if (isMounted) {
          const message = caughtError instanceof Error ? caughtError.message : "Could not load reports."

          if (message.toLowerCase().includes("token") || message.toLowerCase().includes("authenticated")) {
            logout()
            navigate("/login")
            return
          }

          setError(message)
        }
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }

    loadReports()

    return () => {
      isMounted = false
    }
  }, [logout, navigate, token])

  const parsedReports = useMemo<ParsedReport[]>(
    () =>
      reports.map((report) => ({
        ...report,
        keywordsList: parseKeywords(report.keywords),
        suggestionsList: parseSuggestions(report.suggestions),
      })),
    [reports]
  )

  function removeReport(reportId: number) {
    setReports((currentReports) => currentReports.filter((report) => report.id !== reportId))
  }

  return { error, isLoading, removeReport, reports: parsedReports }
}

function DashboardHome() {
  const navigate = useNavigate()
  const { error, isLoading, reports } = useUserReports()
  const cards = [
    {
      title: "Analyze Content",
      description: "Paste text and run GEO scoring, keyword extraction, and structure checks.",
      icon: Search,
      to: "/dashboard/analyze",
      cta: "Start Analysis",
    },
    {
      title: "Past Reports",
      description: "Access previous GEO reports and review content performance history.",
      icon: FileText,
      to: "/dashboard/reports",
      cta: "View Reports",
    },
    {
      title: "Profile & Settings",
      description: "Manage account details and application preferences.",
      icon: Settings,
      to: "/dashboard/settings",
      cta: "Open Settings",
    },
  ]
  const insights = useMemo(() => getReportInsights(reports), [reports])

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        Optimize content clarity, structure, and visibility for generative search environments.
      </p>
      {error ? <ErrorAlert message={error} /> : null}
      {isLoading ? (
        <DashboardAnalyticsSkeleton />
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              icon={FileText}
              label="Reports generated"
              value={insights.totalReports}
              detail={insights.latestReportDate ? `Latest ${insights.latestReportDate}` : "No reports yet"}
            />
            <KpiCard
              icon={Gauge}
              label="Average GEO score"
              value={insights.averageGeoScore ? `${insights.averageGeoScore}/100` : "-"}
              detail={insights.scoreTrend}
            />
            <KpiCard
              icon={TrendingUp}
              label="Best report score"
              value={insights.bestGeoScore ? `${insights.bestGeoScore}/100` : "-"}
              detail={insights.bestReportDate ? `Reached ${insights.bestReportDate}` : "Run analysis to start"}
            />
            <KpiCard
              icon={ListChecks}
              label="FAQs detected"
              value={insights.totalFaqs}
              detail={`${insights.totalWords.toLocaleString()} words analyzed`}
            />
          </div>
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(300px,0.65fr)]">
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-xl">Report Performance</CardTitle>
                    <CardDescription>Recent GEO scores from saved reports.</CardDescription>
                  </div>
                  <Badge variant="secondary" className="rounded-full">
                    Last {insights.chartData.length || 0}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <ReportsLineChart data={insights.chartData} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-xl">Score Breakdown</CardTitle>
                <CardDescription>Average report quality signals.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <ScoreBar label="Clarity" value={insights.averageClarityScore} />
                <ScoreBar label="Semantic" value={insights.averageSemanticScore} />
                <ScoreBar label="Structure" value={insights.averageStructureScore} />
                <Separator />
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <Metric compact label="Headings" value={insights.totalHeadings} />
                  <Metric compact label="Bullets" value={insights.totalBullets} />
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-3">
        {cards.map((card) => (
          <Card key={card.title}>
            <CardHeader>
              <card.icon className="mb-4 size-9 text-primary" />
              <CardTitle>{card.title}</CardTitle>
              <CardDescription>{card.description}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button onClick={() => navigate(card.to)}>{card.cta}</Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

function KpiCard({
  detail,
  icon: Icon,
  label,
  value,
}: {
  detail: string
  icon: ComponentType<{ className?: string }>
  label: string
  value: string | number
}) {
  return (
    <Card className="shadow-sm">
      <CardContent className="flex min-h-32 items-start justify-between gap-4 p-5">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="mt-2 truncate text-3xl font-semibold tracking-normal">{value}</p>
          <p className="mt-2 truncate text-xs text-muted-foreground">{detail}</p>
        </div>
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
          <Icon className="size-5" />
        </span>
      </CardContent>
    </Card>
  )
}

function ReportsLineChart({ data }: { data: { label: string; score: number }[] }) {
  if (!data.length) {
    return (
      <div className="flex h-64 items-center justify-center rounded-2xl border bg-muted/40 text-center text-sm text-muted-foreground">
        Generate reports to see score trends here.
      </div>
    )
  }

  const width = 640
  const height = 220
  const padding = 28
  const plotWidth = width - padding * 2
  const plotHeight = height - padding * 2
  const maxScore = Math.max(100, ...data.map((item) => item.score))
  const minScore = Math.min(0, ...data.map((item) => item.score))
  const scoreRange = Math.max(1, maxScore - minScore)
  const points = data.map((item, index) => {
    const x = padding + (data.length === 1 ? plotWidth / 2 : (index / (data.length - 1)) * plotWidth)
    const y = padding + ((maxScore - item.score) / scoreRange) * plotHeight
    return { ...item, x, y }
  })
  const linePath = points.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ")
  const areaPath = `${linePath} L ${points.at(-1)?.x ?? padding} ${height - padding} L ${points[0]?.x ?? padding} ${height - padding} Z`

  return (
    <div className="overflow-hidden rounded-2xl border bg-muted/30 p-3">
      <svg className="h-64 w-full" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Recent report GEO scores">
        <defs>
          <linearGradient id="report-score-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.22" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {[0, 25, 50, 75, 100].map((tick) => {
          const y = padding + ((maxScore - tick) / scoreRange) * plotHeight
          return (
            <g key={tick}>
              <line className="text-border" x1={padding} x2={width - padding} y1={y} y2={y} stroke="currentColor" strokeWidth="1" />
              <text className="fill-muted-foreground text-[10px]" x="4" y={y + 3}>
                {tick}
              </text>
            </g>
          )
        })}
        <path className="text-primary" d={areaPath} fill="url(#report-score-fill)" />
        <path className="text-primary" d={linePath} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="4" />
        {points.map((point) => (
          <g key={`${point.label}-${point.x}`}>
            <circle className="text-primary" cx={point.x} cy={point.y} r="5" fill="currentColor" />
            <circle className="text-primary" cx={point.x} cy={point.y} r="9" fill="currentColor" opacity="0.12" />
          </g>
        ))}
      </svg>
      <div className="grid gap-2 px-2 pb-1 text-xs text-muted-foreground sm:grid-cols-5">
        {data.map((item) => (
          <span key={item.label} className="truncate">
            {item.label}: <span className="font-medium text-foreground">{item.score}</span>
          </span>
        ))}
      </div>
    </div>
  )
}

function ScoreBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="font-medium">{label}</span>
        <span className="text-muted-foreground">{value ? `${value}/100` : "-"}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
      </div>
    </div>
  )
}

function DashboardAnalyticsSkeleton() {
  return (
    <div className="space-y-4" aria-label="Loading dashboard analytics">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Card key={index} className="shadow-sm">
            <CardContent className="p-5">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="mt-3 h-9 w-20" />
              <Skeleton className="mt-3 h-3 w-36" />
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(300px,0.65fr)]">
        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-44" />
            <Skeleton className="h-4 w-56" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-64 w-full rounded-2xl" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-4 w-48" />
          </CardHeader>
          <CardContent className="space-y-4">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-2 w-full rounded-full" />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function getReportInsights(reports: ParsedReport[]) {
  const totalReports = reports.length
  const latestReports = [...reports].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  const chronologicalReports = [...reports].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
  const latestReport = latestReports[0]
  const bestReport = reports.reduce<ParsedReport | null>(
    (best, report) => (!best || report.geoScore > best.geoScore ? report : best),
    null
  )
  const averageGeoScore = average(reports.map((report) => report.geoScore))
  const previousScore = chronologicalReports.at(-2)?.geoScore
  const latestScore = chronologicalReports.at(-1)?.geoScore
  const scoreDelta = latestScore != null && previousScore != null ? latestScore - previousScore : null
  const totalFaqs = reports.reduce((sum, report) => sum + report.faqCount, 0)
  const totalWords = reports.reduce((sum, report) => sum + report.wordCount, 0)
  const totalBullets = reports.reduce((sum, report) => sum + report.bulletCount, 0)
  const totalHeadings = reports.reduce((sum, report) => sum + countHeadings(report.headingCount), 0)

  return {
    averageClarityScore: average(reports.map((report) => report.clarityScore ?? 0).filter(Boolean)),
    averageGeoScore,
    averageSemanticScore: average(reports.map((report) => report.semanticScore ?? 0).filter(Boolean)),
    averageStructureScore: average(reports.map((report) => report.structureScore)),
    bestGeoScore: bestReport?.geoScore ?? 0,
    bestReportDate: bestReport ? formatDate(bestReport.createdAt) : "",
    chartData: chronologicalReports.slice(-5).map((report) => ({
      label: formatShortDate(report.createdAt),
      score: report.geoScore,
    })),
    latestReportDate: latestReport ? formatDate(latestReport.createdAt) : "",
    scoreTrend: scoreDelta == null ? "Compare future reports" : `${scoreDelta >= 0 ? "+" : ""}${scoreDelta} from previous`,
    totalBullets,
    totalFaqs,
    totalHeadings,
    totalReports,
    totalWords,
  }
}

function AnalyzePage() {
  const { token, logout } = useAuth()
  const navigate = useNavigate()
  const [content, setContent] = useState("")
  const [url, setUrl] = useState("")
  const [query, setQuery] = useState("")
  const [result, setResult] = useState<AnalyzeResult | null>(null)
  const [error, setError] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [progressStep, setProgressStep] = useState("")

  async function handleAnalyze() {
    setError("")
    setProgressStep("")

    if (!content.trim() && !url.trim()) {
      setError("Paste content or enter a webpage URL before running the analyzer.")
      return
    }

    if (!token) {
      logout()
      navigate("/login")
      return
    }

    setIsLoading(true)
    setResult(null)
    setProgressStep(analysisSteps[0])
    const progressTimers = [
      window.setTimeout(() => setProgressStep(analysisSteps[1]), 700),
      window.setTimeout(() => setProgressStep(analysisSteps[2]), 1500),
      window.setTimeout(() => setProgressStep(analysisSteps[3]), 2500),
    ]

    try {
      const [analysis] = await Promise.all([analyzeContent(content, content.trim() ? "" : url.trim(), token, query.trim()), wait(3400)])
      setResult(analysis)
      setProgressStep(analysisSteps[4])
    } catch (caughtError) {
      const message = caughtError instanceof Error ? caughtError.message : "Could not analyze content."

      if (message.toLowerCase().includes("token") || message.toLowerCase().includes("authenticated")) {
        logout()
        navigate("/login")
        return
      }

      setError(message)
    } finally {
      progressTimers.forEach((timer) => window.clearTimeout(timer))
      setIsLoading(false)
    }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
      <Card>
        <CardHeader>
          <CardTitle>Content Analyzer</CardTitle>
          <CardDescription>Paste text (or a webpage URL) and the search question it should answer.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="target-query">Target search question (recommended)</Label>
            <Input
              id="target-query"
              placeholder="e.g. what is generative engine optimization"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <p className="text-xs text-muted-foreground">Used to score relevance. Without it, relevance is skipped.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="page-url">Webpage URL (optional, used only if the text box is empty)</Label>
            <Input
              id="page-url"
              type="url"
              placeholder="https://example.com/article"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
            />
          </div>
          <Textarea
            className="min-h-72"
            placeholder="Paste your page text here..."
            value={content}
            onChange={(event) => setContent(event.target.value)}
          />
          {error ? <ErrorAlert message={error} /> : null}
          {isLoading || progressStep ? <AnalysisProgress activeStep={progressStep} isComplete={Boolean(result) && !isLoading} /> : null}
          <Button onClick={handleAnalyze} disabled={isLoading}>
            {isLoading ? "Analyzing..." : "Analyze"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Analysis Result</CardTitle>
          <CardDescription>Results appear here after a successful run.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <AnalysisResultSkeleton />
          ) : result ? (
            <AnalysisResult result={result} />
          ) : (
            <EmptyState text="Run an analysis to see GEO score, keywords, and structure metrics." />
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function AnalysisProgress({ activeStep, isComplete }: { activeStep: string; isComplete: boolean }) {
  const activeIndex = Math.max(0, analysisSteps.indexOf(activeStep))

  return (
    <div className="rounded-2xl border bg-muted/40 p-4">
      <div className="mb-3 flex items-center justify-between gap-3 text-sm">
        <span className={cn("font-medium", !isComplete && "t-shimmer")} data-text={activeStep}>
          {activeStep}
        </span>
        <span className="flex items-center gap-2 text-muted-foreground">
          {isComplete ? <SuccessCheck /> : null}
          {isComplete ? "Complete" : "Working"}
        </span>
      </div>
      <div className="grid gap-2">
        {analysisSteps.map((step, index) => {
          const isDone = isComplete || index < activeIndex
          const isActive = step === activeStep

          return (
            <div key={step} className="flex items-center gap-2 text-sm">
              <span className={cn("size-2 rounded-full bg-muted-foreground/30", (isDone || isActive) && "bg-primary")} />
              <span
                className={cn(
                  "text-muted-foreground",
                  isActive && !isComplete && "t-shimmer font-medium",
                  isActive && isComplete && "font-medium text-foreground",
                  isDone && "text-foreground"
                )}
                data-text={step}
              >
                {step}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function SuccessCheck() {
  return (
    <span className="t-success-check text-primary" data-state="in" aria-hidden="true">
      <svg className="size-5" viewBox="0 0 24 24" fill="none">
        <path
          d="M5 12.5L9.2 16.5L19 7"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  )
}

function AnalysisResultSkeleton() {
  return (
    <div className="space-y-5" aria-label="Loading analysis result">
      <div className="grid grid-cols-2 gap-3">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="rounded-2xl border bg-muted p-4">
            <Skeleton className="h-4 w-16 bg-muted-foreground/10" />
            <Skeleton className="mt-3 h-7 w-20 bg-muted-foreground/10" />
          </div>
        ))}
      </div>
      <Separator />
      <div className="grid gap-2">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="flex justify-between rounded-xl bg-muted px-3 py-2">
            <Skeleton className="h-4 w-24 bg-muted-foreground/10" />
            <Skeleton className="h-4 w-12 bg-muted-foreground/10" />
          </div>
        ))}
      </div>
      <div className="space-y-2">
        <Skeleton className="h-5 w-24" />
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-6 w-20 rounded-full" />
          ))}
        </div>
      </div>
      <div className="space-y-2">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-10 w-full rounded-xl" />
        <Skeleton className="h-10 w-11/12 rounded-xl" />
      </div>
    </div>
  )
}

function FactorBar({ factor }: { factor: GeoFactor }) {
  const measured = factor.score !== null

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="font-medium">{factor.label}</span>
        <span className="shrink-0 text-muted-foreground">
          {measured ? `${factor.score}/100` : "Not measured"} · {measured ? `${factor.effectiveWeight}%` : "0%"} weight
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary" style={{ width: `${measured ? Math.max(0, Math.min(100, factor.score ?? 0)) : 0}%` }} />
      </div>
      <p className="text-xs leading-5 text-muted-foreground">{factor.why}</p>
    </div>
  )
}

function AnalysisResult({ result }: { result: AnalyzeResult }) {
  const factorScore = (key: GeoFactor["key"]) => {
    const score = result.factors?.find((factor) => factor.key === key)?.score
    return score === null || score === undefined ? "-" : `${score}/100`
  }
  const stats = [
    ["Words", result.words],
    ["Sentences", result.sentences],
    ["Paragraphs", result.paragraphs],
    ["Statistics found", result.evidence?.statistics ?? "-"],
    ["Quotations found", result.evidence?.quotations ?? "-"],
    ["Source citations found", result.evidence?.citations ?? "-"],
    ["Q&A pairs (real FAQs)", result.faqCount],
    ["List items", result.bullets],
  ]

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3">
        <Metric label={result.grade ? `GEO Score · ${result.grade}` : "GEO Score"} value={result.geoScore} />
        <Metric label="Evidence" value={factorScore("evidence")} />
        <Metric label="Relevance" value={factorScore("relevance")} />
        <Metric label="Freshness" value={factorScore("freshness")} />
      </div>
      {result.legacy ? (
        <p className="rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground">
          Old v1 score for the same text: {result.legacy.geoScore}/100 (v1 measured mostly readability and formatting).
        </p>
      ) : null}
      {result.extractedText ? (
        <details className="rounded-xl border px-3 py-2 text-sm">
          <summary className="cursor-pointer font-medium">
            Show extracted text ({result.words.toLocaleString()} words ·{" "}
            {result.extraction?.method === "readability" ? "main article only" : "basic extraction, may include menus"})
          </summary>
          {result.extraction?.title ? <p className="mt-2 text-xs text-muted-foreground">Page title: {result.extraction.title}</p> : null}
          <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-muted p-3 font-sans text-xs leading-5">
            {result.extractedText}
          </pre>
          {result.extractedText.length >= 30000 ? (
            <p className="mt-2 text-xs text-muted-foreground">Preview shows the first 30,000 characters. The full page was analyzed.</p>
          ) : null}
          <p className="mt-2 text-xs text-muted-foreground">
            Sections such as References, See also and External links are counted as sources only, not as page content.
          </p>
        </details>
      ) : null}
      {result.factors?.length ? (
        <div className="space-y-4">
          <h3 className="font-medium">GEO factors</h3>
          {result.factors.map((factor) => (
            <FactorBar key={factor.key} factor={factor} />
          ))}
        </div>
      ) : null}
      <Separator />
      <div className="grid gap-2">
        {stats.map(([label, value]) => (
          <div key={label} className="flex justify-between rounded-xl bg-muted px-3 py-2 text-sm">
            <span className="text-muted-foreground">{label}</span>
            <span className="font-medium">{value}</span>
          </div>
        ))}
      </div>
      <div>
        <h3 className="mb-2 font-medium">Key terms</h3>
        <div className="flex flex-wrap gap-2">
          {result.keywords.length ? result.keywords.map((keyword) => <Badge key={keyword}>{keyword}</Badge>) : <Badge variant="secondary">No keywords</Badge>}
        </div>
      </div>
      <div>
        <h3 className="mb-2 font-medium">Suggested Improvements</h3>
        <div className="grid gap-2">
          {result.suggestions.map((suggestion) => (
            <div key={suggestion} className="rounded-xl bg-muted px-3 py-2 text-sm text-muted-foreground">
              {suggestion}
            </div>
          ))}
        </div>
      </div>
      <div>
        <h3 className="mb-2 font-medium">Opening summary</h3>
        <p className="text-sm leading-6 text-muted-foreground">{result.summary || "No summary generated."}</p>
      </div>
      <p className="text-sm text-muted-foreground">
        Source: {result.sourceType === "url" ? result.sourceUrl : "Pasted text"}.{result.query ? ` Target question: "${result.query}".` : ""} Reading time: {result.readingTime}. Readability: {result.readability}. Headings: H1({result.h1}), H2({result.h2}), H3({result.h3}).
      </p>
    </div>
  )
}

function ReportsPage() {
  const { token, logout } = useAuth()
  const navigate = useNavigate()
  const { error, isLoading, removeReport, reports: parsedReports } = useUserReports()
  const [deleteError, setDeleteError] = useState("")
  const [deletingReportId, setDeletingReportId] = useState<number | null>(null)
  const [reportPendingDelete, setReportPendingDelete] = useState<ParsedReport | null>(null)

  async function handleDeleteReport() {
    if (!reportPendingDelete) {
      return
    }

    if (!token) {
      logout()
      navigate("/login")
      return
    }

    setDeleteError("")
    setDeletingReportId(reportPendingDelete.id)

    try {
      await deleteReport(reportPendingDelete.id, token)
      removeReport(reportPendingDelete.id)
      setReportPendingDelete(null)
    } catch (caughtError) {
      const message = caughtError instanceof Error ? caughtError.message : "Could not delete report."

      if (message.toLowerCase().includes("token") || message.toLowerCase().includes("authenticated")) {
        logout()
        navigate("/login")
        return
      }

      setDeleteError(message)
    } finally {
      setDeletingReportId(null)
    }
  }

  if (isLoading) {
    return <ReportsSkeleton />
  }

  if (error) {
    return <ErrorAlert message={error} />
  }

  if (!parsedReports.length) {
    return <EmptyState text="Your analysis reports will appear here after you run content analysis." />
  }

  return (
    <div className="space-y-4">
      {deleteError ? <ErrorAlert message={deleteError} /> : null}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {parsedReports.map((report) => {
          const isDeleting = deletingReportId === report.id

          return (
            <Card key={report.id} size="sm" className="rounded-[2rem] shadow-sm">
              <CardHeader className="gap-2">
                <div className="flex items-start justify-between gap-3">
                  <Badge className="h-7 w-fit rounded-full px-3 text-sm">GEO Score: {report.geoScore}</Badge>
                  <Button
                    size="icon"
                    variant="outline"
                    className="size-8 shrink-0 rounded-full text-destructive hover:bg-destructive/10 hover:text-destructive"
                    aria-label={`Delete report from ${formatDate(report.createdAt)}`}
                    disabled={isDeleting}
                    onClick={() => setReportPendingDelete(report)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
                <CardTitle className="text-xl leading-tight">Report - {formatDate(report.createdAt)}</CardTitle>
                <CardDescription className="text-base leading-relaxed">
                  {report.wordCount} words | {report.sentenceCount} sentences | {report.readingTime}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-3 gap-2">
                  <Metric compact label="Clarity" value={report.clarityScore ?? "-"} />
                  <Metric compact label="Semantic" value={report.semanticScore ?? "-"} />
                  <Metric compact label="Structure" value={`${report.structureScore}/100`} />
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">Keywords</p>
                  <div className="flex flex-wrap gap-1.5">
                    {report.keywordsList.length ? (
                      report.keywordsList.slice(0, 6).map((keyword) => (
                        <span
                          key={keyword}
                          className="max-w-full rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground"
                        >
                          {keyword}
                        </span>
                      ))
                    ) : (
                      <span className="text-sm text-muted-foreground">-</span>
                    )}
                  </div>
                </div>
                {report.sourceUrl ? (
                  <p className="break-words text-xs leading-relaxed text-muted-foreground">Source: {report.sourceUrl}</p>
                ) : null}
                <div className="space-y-2.5">
                  {report.suggestionsList.slice(0, 3).map((suggestion) => (
                    <p
                      key={suggestion}
                      className="rounded-2xl bg-muted/70 px-3.5 py-3 text-sm leading-relaxed text-muted-foreground"
                    >
                      {suggestion}
                    </p>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button size="sm" variant="outline" className="rounded-full" onClick={() => downloadReportPdf(report)}>
                    <Download className="size-4" />
                    PDF
                  </Button>
                  <Button size="sm" variant="outline" className="rounded-full" onClick={() => downloadReportDocx(report)}>
                    <Download className="size-4" />
                    Word
                  </Button>
                  {isDeleting ? (
                    <Badge variant="secondary" className="h-8 rounded-full px-3">
                      Deleting...
                    </Badge>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>
      <AlertDialog open={Boolean(reportPendingDelete)} onOpenChange={(open) => !open && setReportPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this report?</AlertDialogTitle>
            <AlertDialogDescription>
              {reportPendingDelete
                ? `This will permanently delete the report from ${formatDate(reportPendingDelete.createdAt)}. This action cannot be undone.`
                : "This action cannot be undone."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingReportId !== null}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive/10 text-destructive hover:bg-destructive/20"
              disabled={deletingReportId !== null}
              onClick={handleDeleteReport}
            >
              {deletingReportId !== null ? "Deleting..." : "Delete Report"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function ReportsSkeleton() {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Loading reports">
      {Array.from({ length: 6 }).map((_, index) => (
        <Card key={index} size="sm" className="rounded-[2rem] shadow-sm">
          <CardHeader className="gap-2">
            <Skeleton className="h-7 w-32 rounded-full" />
            <Skeleton className="h-7 w-44" />
            <Skeleton className="h-5 w-56 max-w-full" />
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {Array.from({ length: 3 }).map((_, metricIndex) => (
                <div key={metricIndex} className="rounded-2xl border bg-muted p-3">
                  <Skeleton className="h-3 w-12 bg-muted-foreground/10" />
                  <Skeleton className="mt-3 h-5 w-10 bg-muted-foreground/10" />
                </div>
              ))}
            </div>
            <div className="space-y-2">
              <Skeleton className="h-3 w-20" />
              <div className="flex flex-wrap gap-1.5">
                {Array.from({ length: 5 }).map((_, keywordIndex) => (
                  <Skeleton key={keywordIndex} className="h-6 w-16 rounded-full" />
                ))}
              </div>
            </div>
            <div className="space-y-2.5">
              <Skeleton className="h-14 w-full rounded-2xl" />
              <Skeleton className="h-14 w-full rounded-2xl" />
              <Skeleton className="h-14 w-5/6 rounded-2xl" />
            </div>
            <div className="flex gap-2 pt-1">
              <Skeleton className="h-8 w-20 rounded-full" />
              <Skeleton className="h-8 w-24 rounded-full" />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

function SettingsPage() {
  const { token, user, updateUser } = useAuth()
  const [name, setName] = useState(() => user?.name ?? "")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [status, setStatus] = useState("")
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    setName(user?.name ?? "")
  }, [user?.name])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!token) {
      setError("Please log in again before updating your profile.")
      return
    }

    setError("")
    setStatus("")
    setIsSaving(true)

    try {
      const result = await updateProfile(name.trim(), password, token)
      updateUser(result.user)
      setPassword("")
      setStatus(result.message)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Profile update failed.")
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>Account Settings</CardTitle>
        <CardDescription>Update the name shown across your GEO Analyzer account.</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="space-y-6" onSubmit={handleSubmit}>
          <Field id="settings-name" label="Name">
            <Input
              id="settings-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
          </Field>
          <Field id="settings-password" label="New Password">
            <PasswordInput
              id="settings-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Leave blank to keep current password"
              minLength={password ? 6 : undefined}
            />
          </Field>
          {error ? <ErrorAlert message={error} /> : null}
          {status ? (
            <Alert>
              <CheckCircle2 className="size-4" />
              <AlertTitle>Saved</AlertTitle>
              <AlertDescription>{status}</AlertDescription>
            </Alert>
          ) : null}
          <Button type="submit" disabled={isSaving || !name.trim()}>
            {isSaving ? "Saving..." : "Save Changes"}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  )
}

function PasswordInput({ className, disabled, ...props }: Omit<ComponentProps<"input">, "type">) {
  const [isVisible, setIsVisible] = useState(false)
  const label = isVisible ? "Hide password" : "Show password"

  return (
    <div className="relative">
      <Input
        className={cn("pr-12", className)}
        disabled={disabled}
        type={isVisible ? "text" : "password"}
        {...props}
      />
      <button
        type="button"
        aria-label={label}
        aria-pressed={isVisible}
        className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-background/80 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50"
        disabled={disabled}
        onClick={() => setIsVisible((current) => !current)}
      >
        {isVisible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  )
}

function ErrorAlert({ message }: { message: string }) {
  return (
    <Alert variant="destructive">
      <AlertDescription className="text-base font-medium">{message}</AlertDescription>
    </Alert>
  )
}

function EmptyState({ text }: { text: string }) {
  return (
    <Card>
      <CardContent className="flex min-h-40 items-center justify-center text-center text-sm text-muted-foreground">
        {text}
      </CardContent>
    </Card>
  )
}

function Metric({ compact = false, label, value }: { compact?: boolean; label: string; value: string | number }) {
  return (
    <div className={cn("min-w-0 rounded-2xl border bg-muted", compact ? "p-3" : "p-4")}>
      <div className={cn("truncate text-muted-foreground", compact ? "text-xs" : "text-sm")}>{label}</div>
      <div className={cn("mt-1 truncate font-semibold tracking-normal", compact ? "text-xl leading-none" : "text-2xl")}>
        {value}
      </div>
    </div>
  )
}

function parseKeywords(raw: string) {
  try {
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : []
  } catch {
    return []
  }
}

function parseSuggestions(raw: string) {
  if (!raw.trim()) {
    return []
  }

  return raw
    .split(/\n+/)
    .map((item) => item.trim())
    .filter(Boolean)
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  })
}

function formatShortDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  })
}

function average(values: number[]) {
  if (!values.length) {
    return 0
  }

  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)
}

function countHeadings(value: string) {
  if (!value.trim()) {
    return 0
  }

  try {
    const parsed = JSON.parse(value) as unknown

    if (parsed && typeof parsed === "object") {
      return Object.values(parsed).reduce((sum, count) => sum + (typeof count === "number" ? count : 0), 0)
    }
  } catch {
    const matches = value.match(/\d+/g)
    return matches?.reduce((sum, count) => sum + Number(count), 0) ?? 0
  }

  return 0
}

type ExportableReport = Report & {
  keywordsList: string[]
  suggestionsList?: string[]
}

function reportFileName(report: ExportableReport, extension: "pdf" | "docx") {
  const date = new Date(report.createdAt).toISOString().slice(0, 10)
  return `geo-report-${date}-${report.id}.${extension}`
}

function reportRows(report: ExportableReport) {
  return [
    ["GEO Score", String(report.geoScore)],
    ["Clarity & Readability Score", report.clarityScore == null ? "-" : `${report.clarityScore}/100`],
    ["Keyword & Semantic Score", report.semanticScore == null ? "-" : `${report.semanticScore}/100`],
    ["Structure Score", `${report.structureScore}/100`],
    ["Source URL", report.sourceUrl || "-"],
    ["Words", String(report.wordCount)],
    ["Characters", String(report.characterCount)],
    ["Sentences", String(report.sentenceCount)],
    ["Paragraphs", String(report.paragraphCount)],
    ["Reading Time", report.readingTime || "-"],
    ["FAQ Count", String(report.faqCount)],
    ["Headings", report.headingCount || "-"],
    ["Bullets", String(report.bulletCount)],
    ["Keywords", report.keywordsList.join(", ") || "-"],
  ]
}

async function downloadReportPdf(report: ExportableReport) {
  const { jsPDF } = await import("jspdf")
  const pdf = new jsPDF()
  const margin = 18
  const pageWidth = pdf.internal.pageSize.getWidth()
  const pageHeight = pdf.internal.pageSize.getHeight()
  let y = 20

  function addWrappedText(text: string, size = 11, gap = 7) {
    pdf.setFontSize(size)
    const lines = pdf.splitTextToSize(text, pageWidth - margin * 2) as string[]

    lines.forEach((line) => {
      if (y > pageHeight - 18) {
        pdf.addPage()
        y = 20
      }
      pdf.text(line, margin, y)
      y += gap
    })
  }

  pdf.setFont("helvetica", "bold")
  addWrappedText(`GEO Analyzer Report - ${formatDate(report.createdAt)}`, 18, 9)
  pdf.setFont("helvetica", "normal")
  y += 3

  reportRows(report).forEach(([label, value]) => {
    addWrappedText(`${label}: ${value}`, 11, 7)
  })

  y += 4
  pdf.setFont("helvetica", "bold")
  addWrappedText("Suggestions / Summary", 14, 8)
  pdf.setFont("helvetica", "normal")
  addWrappedText((report.suggestionsList?.join("\n") || report.suggestions) || "No suggestions generated.", 11, 7)

  y += 4
  pdf.setFont("helvetica", "bold")
  addWrappedText("Analyzed Content", 14, 8)
  pdf.setFont("helvetica", "normal")
  addWrappedText(report.content || "No content stored with this report.", 10, 6)

  pdf.save(reportFileName(report, "pdf"))
}

async function downloadReportDocx(report: ExportableReport) {
  const [{ Document, Packer, Paragraph, TextRun }, { saveAs }] = await Promise.all([
    import("docx"),
    import("file-saver"),
  ])
  const document = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            children: [
              new TextRun({
                text: `GEO Analyzer Report - ${formatDate(report.createdAt)}`,
                bold: true,
                size: 32,
              }),
            ],
          }),
          new Paragraph({ text: "" }),
          ...reportRows(report).map(
            ([label, value]) =>
              new Paragraph({
                children: [
                  new TextRun({ text: `${label}: `, bold: true }),
                  new TextRun(value),
                ],
              })
          ),
          new Paragraph({ text: "" }),
          new Paragraph({
            children: [new TextRun({ text: "Suggestions / Summary", bold: true, size: 26 })],
          }),
          ...(report.suggestionsList?.length ? report.suggestionsList : [report.suggestions || "No suggestions generated."]).map(
            (suggestion) => new Paragraph({ text: suggestion })
          ),
          new Paragraph({ text: "" }),
          new Paragraph({
            children: [new TextRun({ text: "Analyzed Content", bold: true, size: 26 })],
          }),
          ...splitContentForDocx(report.content || "No content stored with this report.").map(
            (paragraph) => new Paragraph({ text: paragraph })
          ),
        ],
      },
    ],
  })

  const blob = await Packer.toBlob(document)
  saveAs(blob, reportFileName(report, "docx"))
}

function splitContentForDocx(content: string) {
  return content
    .split(/\n+/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
}

export default App
