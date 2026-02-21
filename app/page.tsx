'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import {
  Send,
  Droplets,
  Activity,
  User,
  LayoutDashboard,
  MessageSquare,
  ChevronDown,
  ChevronUp,
  Menu,
  X,
  Loader2,
  Apple,
  Flame,
  AlertTriangle,
  Plus,
  Utensils,
  Heart,
  Target,
  Leaf,
  Clock,
  TrendingUp,
  Zap,
} from 'lucide-react'

// ========== CONSTANTS ==========
const AGENT_ID = '6999710366df46343521bf44'

const LS_KEYS = {
  meals: 'nutritrack_meals',
  water: 'nutritrack_water',
  profile: 'nutritrack_profile',
  healthMetrics: 'nutritrack_health_metrics',
  weeklyCalories: 'nutritrack_weekly_calories',
  lastDate: 'nutritrack_last_date',
}

// ========== TYPES ==========
interface FoodItem {
  name: string
  calories: number
  protein_g: number
  carbs_g: number
  fats_g: number
}

interface MealData {
  meal_type: string
  food_items: FoodItem[]
  total_calories: number
  total_protein_g: number
  total_carbs_g: number
  total_fats_g: number
}

interface WaterData {
  glasses_logged: number
  total_today: number
  daily_goal: number
}

interface HealthMetric {
  metric_type: string
  value: number
  unit: string
}

interface MealSuggestion {
  name: string
  description: string
  calories: number
  protein_g: number
  carbs_g: number
  fats_g: number
  ingredients: string[]
}

interface DailySummary {
  total_calories: number
  calorie_goal: number
  total_protein_g: number
  total_carbs_g: number
  total_fats_g: number
  meals_logged: number
  water_glasses: number
}

interface ParsedAgentResponse {
  response_type: string
  message: string
  meal_data: MealData | null
  water_data: WaterData | null
  health_metric: HealthMetric | null
  meal_suggestions: MealSuggestion[] | null
  daily_summary: DailySummary | null
  warning: string | null
}

interface ChatMessage {
  id: string
  role: 'user' | 'agent'
  text: string
  data: ParsedAgentResponse | null
  timestamp: number
}

interface StoredMeal {
  id: string
  meal_type: string
  food_items: FoodItem[]
  total_calories: number
  total_protein_g: number
  total_carbs_g: number
  total_fats_g: number
  timestamp: number
}

interface UserProfile {
  age: string
  height: string
  weight: string
  gender: string
  targetWeight: string
  calorieGoal: string
  activityLevel: string
  dietaryPreferences: string[]
  allergies: string[]
  trackWeight: boolean
  trackBloodSugar: boolean
  trackBloodPressure: boolean
}

interface HealthMetricEntry {
  metric_type: string
  value: number
  unit: string
  timestamp: number
}

// ========== RESPONSE PARSER ==========
function parseAgentResponse(result: any): ParsedAgentResponse | null {
  if (!result) return null
  let data = result?.response?.result
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data)
    } catch {
      try {
        data = JSON.parse(JSON.parse(data))
      } catch {
        return {
          response_type: 'general',
          message: data,
          meal_data: null,
          water_data: null,
          health_metric: null,
          meal_suggestions: null,
          daily_summary: null,
          warning: null,
        }
      }
    }
  }
  if (!data || typeof data !== 'object') {
    const msg = result?.response?.message || result?.response?.result?.text || String(data || '')
    return {
      response_type: 'general',
      message: msg,
      meal_data: null,
      water_data: null,
      health_metric: null,
      meal_suggestions: null,
      daily_summary: null,
      warning: null,
    }
  }
  return {
    response_type: data.response_type || 'general',
    message: data.message || '',
    meal_data: data.meal_data || null,
    water_data: data.water_data || null,
    health_metric: data.health_metric || null,
    meal_suggestions: Array.isArray(data.meal_suggestions) ? data.meal_suggestions : null,
    daily_summary: data.daily_summary || null,
    warning: data.warning || null,
  }
}

// ========== MARKDOWN RENDERER ==========
function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-1.5">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-semibold text-sm mt-3 mb-1">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-semibold text-base mt-3 mb-1">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-bold text-lg mt-4 mb-2">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm leading-relaxed">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

// ========== LOCALSTORAGE HELPERS ==========
function lsGet<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function lsSet(key: string, value: any) {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // ignore quota errors
  }
}

function getTodayStr() {
  return new Date().toISOString().split('T')[0]
}

// ========== SAMPLE DATA ==========
function getSampleMeals(): StoredMeal[] {
  const now = Date.now()
  return [
    {
      id: 's1',
      meal_type: 'breakfast',
      food_items: [
        { name: 'Oatmeal with Berries', calories: 320, protein_g: 12, carbs_g: 54, fats_g: 6 },
        { name: 'Green Smoothie', calories: 180, protein_g: 8, carbs_g: 28, fats_g: 4 },
      ],
      total_calories: 500,
      total_protein_g: 20,
      total_carbs_g: 82,
      total_fats_g: 10,
      timestamp: now - 4 * 3600000,
    },
    {
      id: 's2',
      meal_type: 'lunch',
      food_items: [
        { name: 'Grilled Chicken Salad', calories: 420, protein_g: 38, carbs_g: 18, fats_g: 22 },
        { name: 'Quinoa Side', calories: 180, protein_g: 7, carbs_g: 30, fats_g: 3 },
      ],
      total_calories: 600,
      total_protein_g: 45,
      total_carbs_g: 48,
      total_fats_g: 25,
      timestamp: now - 2 * 3600000,
    },
    {
      id: 's3',
      meal_type: 'snack',
      food_items: [{ name: 'Greek Yogurt with Honey', calories: 200, protein_g: 15, carbs_g: 22, fats_g: 6 }],
      total_calories: 200,
      total_protein_g: 15,
      total_carbs_g: 22,
      total_fats_g: 6,
      timestamp: now - 1 * 3600000,
    },
  ]
}

function getSampleWeekly(): number[] {
  return [1850, 2100, 1950, 2200, 1800, 2050, 1300]
}

// ========== PROGRESS RING COMPONENT ==========
function ProgressRing({
  value,
  max,
  size = 80,
  strokeWidth = 6,
  color,
  label,
  unit,
}: {
  value: number
  max: number
  size?: number
  strokeWidth?: number
  color: string
  label: string
  unit: string
}) {
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const safeMax = max > 0 ? max : 1
  const pct = Math.min(value / safeMax, 1)
  const offset = circumference - pct * circumference
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="hsl(160 25% 90%)" strokeWidth={strokeWidth} />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            className="transition-all duration-700"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-sm font-semibold tracking-tight">{value}</span>
          <span className="text-[10px] text-muted-foreground">{unit}</span>
        </div>
      </div>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
    </div>
  )
}

// ========== HYDRATION VISUAL ==========
function HydrationIndicator({ current, goal }: { current: number; goal: number }) {
  const safeGoal = goal > 0 ? goal : 8
  const pct = Math.min(current / safeGoal, 1) * 100
  return (
    <div className="flex items-center gap-3">
      <div className="relative w-10 h-16 rounded-lg border-2 border-primary/30 overflow-hidden bg-white/40">
        <div
          className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-blue-400 to-blue-300/60 transition-all duration-500 rounded-b-md"
          style={{ height: `${pct}%` }}
        />
      </div>
      <div>
        <p className="text-sm font-semibold">{current}/{safeGoal} glasses</p>
        <p className="text-xs text-muted-foreground">{Math.round(pct)}% of daily goal</p>
      </div>
    </div>
  )
}

// ========== WEEKLY CHART (SVG) ==========
function WeeklyChart({ data }: { data: number[] }) {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const safeData = Array.isArray(data) && data.length === 7 ? data : [0, 0, 0, 0, 0, 0, 0]
  const maxVal = Math.max(...safeData, 1)
  const chartH = 120
  const barW = 28
  const gap = 12
  const totalW = safeData.length * (barW + gap) - gap
  return (
    <div className="w-full overflow-x-auto">
      <svg width={totalW + 20} height={chartH + 30} className="mx-auto">
        {safeData.map((val, i) => {
          const barH = (val / maxVal) * chartH
          const x = 10 + i * (barW + gap)
          const y = chartH - barH
          return (
            <g key={i}>
              <rect x={x} y={y} width={barW} height={barH} rx={6} fill="hsl(160 85% 35%)" opacity={0.75 + (i === safeData.length - 1 ? 0.25 : 0)} />
              <text x={x + barW / 2} y={chartH + 16} textAnchor="middle" className="fill-muted-foreground text-[10px]">
                {days[i]}
              </text>
              {val > 0 && (
                <text x={x + barW / 2} y={y - 4} textAnchor="middle" className="fill-foreground text-[9px] font-medium">
                  {val}
                </text>
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

// ========== MEAL CARD ==========
function MealCard({ meal }: { meal: StoredMeal }) {
  const [expanded, setExpanded] = useState(false)
  const typeIcon: Record<string, React.ReactNode> = {
    breakfast: <Leaf className="h-3.5 w-3.5" />,
    lunch: <Utensils className="h-3.5 w-3.5" />,
    dinner: <Flame className="h-3.5 w-3.5" />,
    snack: <Apple className="h-3.5 w-3.5" />,
  }
  const time = new Date(meal.timestamp)
  const timeStr = time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  return (
    <div className="rounded-xl bg-white/60 backdrop-blur-md border border-white/30 p-3 shadow-sm hover:shadow-md transition-all duration-200">
      <button onClick={() => setExpanded(!expanded)} className="w-full text-left flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-primary/10 text-primary shrink-0">
            {typeIcon[meal.meal_type] ?? <Utensils className="h-3.5 w-3.5" />}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold capitalize truncate">{meal.meal_type}</p>
            <p className="text-[11px] text-muted-foreground">{timeStr}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Badge variant="secondary" className="text-xs font-semibold">{meal.total_calories} cal</Badge>
          {expanded ? <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" /> : <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />}
        </div>
      </button>
      {expanded && (
        <div className="mt-3 space-y-2 border-t border-border/50 pt-3">
          {Array.isArray(meal.food_items) &&
            meal.food_items.map((item, idx) => (
              <div key={idx} className="flex items-center justify-between text-xs">
                <span className="text-foreground/80">{item.name}</span>
                <span className="text-muted-foreground">{item.calories} cal</span>
              </div>
            ))}
          <div className="flex gap-2 pt-1 flex-wrap">
            <Badge variant="outline" className="text-[10px]">P: {meal.total_protein_g}g</Badge>
            <Badge variant="outline" className="text-[10px]">C: {meal.total_carbs_g}g</Badge>
            <Badge variant="outline" className="text-[10px]">F: {meal.total_fats_g}g</Badge>
          </div>
        </div>
      )}
    </div>
  )
}

// ========== CHAT RESPONSE RENDERER ==========
function AgentResponseCard({ data }: { data: ParsedAgentResponse }) {
  return (
    <div className="space-y-3">
      {data.message && <div className="text-sm leading-relaxed">{renderMarkdown(data.message)}</div>}

      {data.warning && (
        <div className="flex items-start gap-2 bg-destructive/10 text-destructive border border-destructive/20 rounded-xl px-3 py-2">
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
          <p className="text-xs">{data.warning}</p>
        </div>
      )}

      {data.meal_data && (
        <div className="rounded-xl bg-white/50 backdrop-blur border border-white/20 p-3 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary flex items-center gap-1.5">
            <Utensils className="h-3 w-3" /> {data.meal_data.meal_type} logged
          </p>
          {Array.isArray(data.meal_data.food_items) &&
            data.meal_data.food_items.map((item, idx) => (
              <div key={idx} className="flex items-center justify-between text-xs">
                <span>{item.name}</span>
                <span className="text-muted-foreground">{item.calories} cal</span>
              </div>
            ))}
          <div className="flex gap-2 pt-1 flex-wrap">
            <Badge className="text-[10px] bg-orange-100 text-orange-700 border-orange-200">{data.meal_data.total_calories} cal</Badge>
            <Badge variant="outline" className="text-[10px]">P: {data.meal_data.total_protein_g}g</Badge>
            <Badge variant="outline" className="text-[10px]">C: {data.meal_data.total_carbs_g}g</Badge>
            <Badge variant="outline" className="text-[10px]">F: {data.meal_data.total_fats_g}g</Badge>
          </div>
        </div>
      )}

      {data.water_data && (
        <div className="rounded-xl bg-blue-50/60 backdrop-blur border border-blue-100/40 p-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-600 flex items-center gap-1.5 mb-2">
            <Droplets className="h-3 w-3" /> Hydration Update
          </p>
          <HydrationIndicator current={data.water_data.total_today ?? 0} goal={data.water_data.daily_goal ?? 8} />
          <p className="text-xs text-muted-foreground mt-1">+{data.water_data.glasses_logged ?? 0} glass(es) logged</p>
        </div>
      )}

      {data.health_metric && (
        <div className="rounded-xl bg-purple-50/60 backdrop-blur border border-purple-100/40 p-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-purple-600 flex items-center gap-1.5">
            <Activity className="h-3 w-3" /> {data.health_metric.metric_type}
          </p>
          <p className="text-lg font-bold mt-1">
            {data.health_metric.value} <span className="text-sm text-muted-foreground">{data.health_metric.unit}</span>
          </p>
        </div>
      )}

      {Array.isArray(data.meal_suggestions) && data.meal_suggestions.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary flex items-center gap-1.5">
            <Leaf className="h-3 w-3" /> Meal Suggestions
          </p>
          {data.meal_suggestions.map((sug, idx) => (
            <div key={idx} className="rounded-xl bg-white/50 backdrop-blur border border-white/20 p-3 space-y-1.5">
              <div className="flex items-start justify-between">
                <p className="text-sm font-semibold">{sug.name}</p>
                <Badge className="text-[10px] bg-primary/10 text-primary border-primary/20">{sug.calories} cal</Badge>
              </div>
              <p className="text-xs text-muted-foreground">{sug.description}</p>
              <div className="flex gap-2 flex-wrap">
                <Badge variant="outline" className="text-[10px]">P: {sug.protein_g}g</Badge>
                <Badge variant="outline" className="text-[10px]">C: {sug.carbs_g}g</Badge>
                <Badge variant="outline" className="text-[10px]">F: {sug.fats_g}g</Badge>
              </div>
              {Array.isArray(sug.ingredients) && sug.ingredients.length > 0 && (
                <div className="pt-1">
                  <p className="text-[10px] text-muted-foreground font-medium mb-0.5">Ingredients:</p>
                  <div className="flex gap-1 flex-wrap">
                    {sug.ingredients.map((ing, j) => (
                      <Badge key={j} variant="secondary" className="text-[10px]">{ing}</Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {data.daily_summary && (
        <div className="rounded-xl bg-emerald-50/60 backdrop-blur border border-emerald-100/40 p-3 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
            <Target className="h-3 w-3" /> Daily Summary
          </p>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <p className="text-xs text-muted-foreground">Calories</p>
              <p className="text-sm font-bold">{data.daily_summary.total_calories} / {data.daily_summary.calorie_goal}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Meals</p>
              <p className="text-sm font-bold">{data.daily_summary.meals_logged}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Protein</p>
              <p className="text-sm font-bold">{data.daily_summary.total_protein_g}g</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Water</p>
              <p className="text-sm font-bold">{data.daily_summary.water_glasses} glasses</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Carbs</p>
              <p className="text-sm font-bold">{data.daily_summary.total_carbs_g}g</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Fats</p>
              <p className="text-sm font-bold">{data.daily_summary.total_fats_g}g</p>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ========== ERROR BOUNDARY ==========
class PageErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ========== DEFAULT PROFILE ==========
const defaultProfile: UserProfile = {
  age: '',
  height: '',
  weight: '',
  gender: '',
  targetWeight: '',
  calorieGoal: '2000',
  activityLevel: 'moderate',
  dietaryPreferences: [],
  allergies: [],
  trackWeight: true,
  trackBloodSugar: false,
  trackBloodPressure: false,
}

const dietaryOptions = ['Vegetarian', 'Vegan', 'Gluten-Free', 'Keto', 'Paleo', 'Dairy-Free', 'Nut-Free', 'Low-Carb']

// ========== MAIN PAGE ==========
export default function Page() {
  // ---------- Navigation ----------
  const [activeScreen, setActiveScreen] = useState<'dashboard' | 'chat' | 'profile'>('dashboard')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sampleData, setSampleData] = useState(false)

  // ---------- Data State ----------
  const [meals, setMeals] = useState<StoredMeal[]>([])
  const [waterIntake, setWaterIntake] = useState(0)
  const [waterGoal, setWaterGoal] = useState(8)
  const [profile, setProfile] = useState<UserProfile>(defaultProfile)
  const [healthMetrics, setHealthMetrics] = useState<HealthMetricEntry[]>([])
  const [weeklyCalories, setWeeklyCalories] = useState<number[]>([0, 0, 0, 0, 0, 0, 0])

  // ---------- Chat State ----------
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([])
  const [chatInput, setChatInput] = useState('')
  const [chatLoading, setChatLoading] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const sessionIdRef = useRef<string>('')
  const chatEndRef = useRef<HTMLDivElement>(null)
  const [dateStr, setDateStr] = useState('')

  // ---------- Profile form state ----------
  const [allergyInput, setAllergyInput] = useState('')
  const [profileSaved, setProfileSaved] = useState(false)

  // ---------- Status messages ----------
  const [statusMsg, setStatusMsg] = useState('')

  // ---------- Initialize ----------
  useEffect(() => {
    setDateStr(getTodayStr())
    sessionIdRef.current = `nt_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`

    // Check daily reset
    const lastDate = lsGet<string>(LS_KEYS.lastDate, '')
    const today = getTodayStr()
    if (lastDate !== today) {
      // Push yesterday calories into weekly and reset
      const prevWeekly = lsGet<number[]>(LS_KEYS.weeklyCalories, [0, 0, 0, 0, 0, 0, 0])
      const prevMeals = lsGet<StoredMeal[]>(LS_KEYS.meals, [])
      const prevDayCals = prevMeals.reduce((s, m) => s + (m.total_calories || 0), 0)
      const newWeekly = [...prevWeekly.slice(1), prevDayCals]
      lsSet(LS_KEYS.weeklyCalories, newWeekly)
      setWeeklyCalories(newWeekly)

      // Reset daily
      lsSet(LS_KEYS.meals, [])
      lsSet(LS_KEYS.water, 0)
      lsSet(LS_KEYS.lastDate, today)
      setMeals([])
      setWaterIntake(0)
    } else {
      setMeals(lsGet<StoredMeal[]>(LS_KEYS.meals, []))
      setWaterIntake(lsGet<number>(LS_KEYS.water, 0))
      setWeeklyCalories(lsGet<number[]>(LS_KEYS.weeklyCalories, [0, 0, 0, 0, 0, 0, 0]))
    }

    setProfile(lsGet<UserProfile>(LS_KEYS.profile, defaultProfile))
    setHealthMetrics(lsGet<HealthMetricEntry[]>(LS_KEYS.healthMetrics, []))
  }, [])

  // Scroll chat to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [chatMessages])

  // ---------- Derived data ----------
  const displayMeals = sampleData ? getSampleMeals() : meals
  const displayWater = sampleData ? 5 : waterIntake
  const displayWeekly = sampleData ? getSampleWeekly() : weeklyCalories

  const totalCalories = displayMeals.reduce((s, m) => s + (m.total_calories || 0), 0)
  const totalProtein = displayMeals.reduce((s, m) => s + (m.total_protein_g || 0), 0)
  const totalCarbs = displayMeals.reduce((s, m) => s + (m.total_carbs_g || 0), 0)
  const totalFats = displayMeals.reduce((s, m) => s + (m.total_fats_g || 0), 0)
  const calorieGoal = parseInt(profile.calorieGoal) || 2000

  // ---------- Agent call ----------
  const sendToAgent = useCallback(
    async (message: string) => {
      if (!message.trim()) return
      setChatLoading(true)
      setActiveAgentId(AGENT_ID)

      const userMsg: ChatMessage = {
        id: `u_${Date.now()}`,
        role: 'user',
        text: message,
        data: null,
        timestamp: Date.now(),
      }
      setChatMessages((prev) => [...prev, userMsg])
      setChatInput('')

      // Build context from profile
      const profileCtx = profile.age
        ? ` [User profile: age ${profile.age}, ${profile.gender || 'not specified'}, ${profile.weight || '?'}kg, goal ${profile.calorieGoal || '2000'} cal/day, activity: ${profile.activityLevel || 'moderate'}, prefs: ${profile.dietaryPreferences?.join(', ') || 'none'}, allergies: ${profile.allergies?.join(', ') || 'none'}]`
        : ''

      try {
        const result = await callAIAgent(message + profileCtx, AGENT_ID, {
          session_id: sessionIdRef.current,
        })
        const parsed = parseAgentResponse(result)

        const agentMsg: ChatMessage = {
          id: `a_${Date.now()}`,
          role: 'agent',
          text: parsed?.message || result?.response?.message || 'No response received.',
          data: parsed,
          timestamp: Date.now(),
        }
        setChatMessages((prev) => [...prev, agentMsg])

        // Process response data into localStorage
        if (parsed) {
          if (parsed.meal_data) {
            const newMeal: StoredMeal = {
              id: `m_${Date.now()}`,
              meal_type: parsed.meal_data.meal_type || 'snack',
              food_items: Array.isArray(parsed.meal_data.food_items) ? parsed.meal_data.food_items : [],
              total_calories: parsed.meal_data.total_calories || 0,
              total_protein_g: parsed.meal_data.total_protein_g || 0,
              total_carbs_g: parsed.meal_data.total_carbs_g || 0,
              total_fats_g: parsed.meal_data.total_fats_g || 0,
              timestamp: Date.now(),
            }
            setMeals((prev) => {
              const next = [...prev, newMeal]
              lsSet(LS_KEYS.meals, next)
              return next
            })
            setStatusMsg('Meal logged successfully!')
            setTimeout(() => setStatusMsg(''), 3000)
          }

          if (parsed.water_data) {
            const newWater = parsed.water_data.total_today ?? waterIntake + (parsed.water_data.glasses_logged ?? 1)
            setWaterIntake(newWater)
            lsSet(LS_KEYS.water, newWater)
            if (parsed.water_data.daily_goal) {
              setWaterGoal(parsed.water_data.daily_goal)
            }
          }

          if (parsed.health_metric) {
            const entry: HealthMetricEntry = {
              metric_type: parsed.health_metric.metric_type || 'unknown',
              value: parsed.health_metric.value || 0,
              unit: parsed.health_metric.unit || '',
              timestamp: Date.now(),
            }
            setHealthMetrics((prev) => {
              const next = [...prev, entry]
              lsSet(LS_KEYS.healthMetrics, next)
              return next
            })
          }
        }
      } catch {
        const errMsg: ChatMessage = {
          id: `e_${Date.now()}`,
          role: 'agent',
          text: 'Sorry, something went wrong. Please try again.',
          data: null,
          timestamp: Date.now(),
        }
        setChatMessages((prev) => [...prev, errMsg])
      } finally {
        setChatLoading(false)
        setActiveAgentId(null)
      }
    },
    [profile, waterIntake]
  )

  // ---------- Quick actions ----------
  const handleLogWater = () => {
    setActiveScreen('chat')
    setTimeout(() => sendToAgent('Log 1 glass of water'), 100)
  }

  const handleQuickChip = (text: string) => {
    sendToAgent(text)
  }

  // ---------- Profile save ----------
  const saveProfile = () => {
    lsSet(LS_KEYS.profile, profile)
    setProfileSaved(true)
    setTimeout(() => setProfileSaved(false), 3000)
  }

  const toggleDietPref = (pref: string) => {
    setProfile((prev) => {
      const prefs = Array.isArray(prev.dietaryPreferences) ? prev.dietaryPreferences : []
      return {
        ...prev,
        dietaryPreferences: prefs.includes(pref) ? prefs.filter((p) => p !== pref) : [...prefs, pref],
      }
    })
  }

  const addAllergy = () => {
    if (!allergyInput.trim()) return
    setProfile((prev) => ({
      ...prev,
      allergies: [...(Array.isArray(prev.allergies) ? prev.allergies : []), allergyInput.trim()],
    }))
    setAllergyInput('')
  }

  const removeAllergy = (a: string) => {
    setProfile((prev) => ({
      ...prev,
      allergies: Array.isArray(prev.allergies) ? prev.allergies.filter((x) => x !== a) : [],
    }))
  }

  // ---------- Format date for header ----------
  const headerDate = dateStr
    ? new Date(dateStr + 'T00:00:00').toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      })
    : ''

  // ========== SIDEBAR ==========
  const navItems = [
    { id: 'dashboard' as const, label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: 'chat' as const, label: 'Chat', icon: <MessageSquare className="h-4 w-4" /> },
    { id: 'profile' as const, label: 'Profile', icon: <User className="h-4 w-4" /> },
  ]

  return (
    <PageErrorBoundary>
      <div className="min-h-screen bg-gradient-to-br from-[hsl(160,40%,94%)] via-[hsl(180,35%,93%)] to-[hsl(140,40%,94%)] text-foreground font-sans">
        {/* Mobile overlay */}
        {sidebarOpen && (
          <div className="fixed inset-0 bg-black/30 z-40 lg:hidden" onClick={() => setSidebarOpen(false)} />
        )}

        {/* Sidebar */}
        <aside
          className={`fixed top-0 left-0 h-full w-60 bg-white/70 backdrop-blur-2xl border-r border-white/30 z-50 transition-transform duration-300 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0 flex flex-col`}
        >
          <div className="p-6 pb-4">
            <div className="flex items-center gap-2.5 mb-1">
              <div className="w-8 h-8 rounded-xl bg-primary flex items-center justify-center">
                <Leaf className="h-4 w-4 text-primary-foreground" />
              </div>
              <h1 className="text-lg font-bold tracking-tight text-foreground">NutriTrack</h1>
            </div>
            <p className="text-[11px] text-muted-foreground ml-[42px]">{headerDate}</p>
          </div>

          <Separator className="mx-4 bg-border/50" />

          <nav className="flex-1 p-4 space-y-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  setActiveScreen(item.id)
                  setSidebarOpen(false)
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ${activeScreen === item.id ? 'bg-primary/10 text-primary shadow-sm' : 'text-muted-foreground hover:bg-white/60 hover:text-foreground'}`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </nav>

          <div className="p-4 border-t border-border/50">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Sample Data</span>
              <Switch checked={sampleData} onCheckedChange={setSampleData} />
            </div>
          </div>

          {/* Agent Status */}
          <div className="p-4 border-t border-border/50">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">Agent Status</p>
            <div className="flex items-center gap-2">
              <div className={`w-2 h-2 rounded-full ${activeAgentId ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400'}`} />
              <span className="text-[11px] text-muted-foreground">
                {activeAgentId ? 'Processing...' : 'Ready'}
              </span>
            </div>
            <p className="text-[10px] text-muted-foreground mt-1 truncate">NutriTrack Wellness Agent</p>
          </div>
        </aside>

        {/* Main content */}
        <div className="lg:ml-60 min-h-screen flex flex-col">
          {/* Header */}
          <header className="sticky top-0 z-30 bg-white/60 backdrop-blur-xl border-b border-white/30">
            <div className="flex items-center justify-between px-4 lg:px-6 py-3">
              <div className="flex items-center gap-3">
                <button className="lg:hidden p-1.5" onClick={() => setSidebarOpen(true)}>
                  <Menu className="h-5 w-5" />
                </button>
                <div className="lg:hidden flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center">
                    <Leaf className="h-3.5 w-3.5 text-primary-foreground" />
                  </div>
                  <h1 className="text-base font-bold tracking-tight">NutriTrack</h1>
                </div>
                <h2 className="hidden lg:block text-sm font-semibold capitalize">{activeScreen}</h2>
              </div>
              <div className="flex items-center gap-3">
                {statusMsg && (
                  <Badge variant="secondary" className="text-xs animate-pulse">{statusMsg}</Badge>
                )}
                <Badge className="bg-primary/10 text-primary border-primary/20 text-xs font-semibold">
                  <Flame className="h-3 w-3 mr-1" /> {totalCalories} / {calorieGoal} cal
                </Badge>
              </div>
            </div>
          </header>

          {/* Content area */}
          <main className="flex-1 overflow-y-auto">
            {/* ========== DASHBOARD ========== */}
            {activeScreen === 'dashboard' && (
              <div className="p-4 lg:p-6 space-y-6">
                {/* Summary cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="rounded-2xl bg-white/60 backdrop-blur-md border border-white/30 p-4 shadow-sm flex flex-col items-center">
                    <ProgressRing value={totalCalories} max={calorieGoal} color="hsl(160, 85%, 35%)" label="Calories" unit="cal" size={90} strokeWidth={7} />
                    <p className="text-[10px] text-muted-foreground mt-1">{Math.max(calorieGoal - totalCalories, 0)} remaining</p>
                  </div>
                  <div className="rounded-2xl bg-white/60 backdrop-blur-md border border-white/30 p-4 shadow-sm flex flex-col items-center">
                    <ProgressRing value={totalProtein} max={150} color="hsl(200, 70%, 50%)" label="Protein" unit="g" size={90} strokeWidth={7} />
                    <p className="text-[10px] text-muted-foreground mt-1">of 150g goal</p>
                  </div>
                  <div className="rounded-2xl bg-white/60 backdrop-blur-md border border-white/30 p-4 shadow-sm flex flex-col items-center">
                    <ProgressRing value={totalCarbs} max={250} color="hsl(45, 95%, 50%)" label="Carbs" unit="g" size={90} strokeWidth={7} />
                    <p className="text-[10px] text-muted-foreground mt-1">of 250g goal</p>
                  </div>
                  <div className="rounded-2xl bg-white/60 backdrop-blur-md border border-white/30 p-4 shadow-sm flex flex-col items-center">
                    <ProgressRing value={totalFats} max={65} color="hsl(280, 65%, 55%)" label="Fats" unit="g" size={90} strokeWidth={7} />
                    <p className="text-[10px] text-muted-foreground mt-1">of 65g goal</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Meal timeline */}
                  <div className="lg:col-span-2 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold flex items-center gap-2">
                        <Clock className="h-4 w-4 text-primary" /> Meal Log
                      </h3>
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-xs rounded-xl bg-white/60 backdrop-blur border-white/30"
                        onClick={() => setActiveScreen('chat')}
                      >
                        <Plus className="h-3 w-3 mr-1" /> Log Meal
                      </Button>
                    </div>

                    {displayMeals.length === 0 ? (
                      <div className="rounded-2xl bg-white/60 backdrop-blur-md border border-white/30 p-8 text-center">
                        <Utensils className="h-8 w-8 text-muted-foreground/40 mx-auto mb-3" />
                        <p className="text-sm font-medium text-muted-foreground mb-1">No meals logged yet</p>
                        <p className="text-xs text-muted-foreground mb-4">Start tracking by chatting with your nutrition agent!</p>
                        <Button
                          size="sm"
                          className="rounded-xl"
                          onClick={() => setActiveScreen('chat')}
                        >
                          <MessageSquare className="h-3.5 w-3.5 mr-1.5" /> Go to Chat
                        </Button>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {displayMeals
                          .sort((a, b) => b.timestamp - a.timestamp)
                          .map((meal) => (
                            <MealCard key={meal.id} meal={meal} />
                          ))}
                      </div>
                    )}

                    {/* Weekly chart */}
                    <div className="rounded-2xl bg-white/60 backdrop-blur-md border border-white/30 p-4 shadow-sm">
                      <h3 className="text-sm font-semibold flex items-center gap-2 mb-3">
                        <TrendingUp className="h-4 w-4 text-primary" /> Weekly Calories
                      </h3>
                      <WeeklyChart data={displayWeekly} />
                    </div>
                  </div>

                  {/* Right column */}
                  <div className="space-y-4">
                    {/* Hydration */}
                    <div className="rounded-2xl bg-white/60 backdrop-blur-md border border-white/30 p-4 shadow-sm">
                      <h3 className="text-sm font-semibold flex items-center gap-2 mb-3">
                        <Droplets className="h-4 w-4 text-blue-500" /> Hydration
                      </h3>
                      <HydrationIndicator current={displayWater} goal={waterGoal} />
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full mt-3 rounded-xl text-xs bg-blue-50/60 border-blue-200/50 text-blue-700 hover:bg-blue-100/60"
                        onClick={handleLogWater}
                      >
                        <Droplets className="h-3 w-3 mr-1" /> Log Water
                      </Button>
                    </div>

                    {/* Health Metrics */}
                    <div className="rounded-2xl bg-white/60 backdrop-blur-md border border-white/30 p-4 shadow-sm">
                      <h3 className="text-sm font-semibold flex items-center gap-2 mb-3">
                        <Heart className="h-4 w-4 text-rose-500" /> Health Metrics
                      </h3>
                      {healthMetrics.length === 0 && !sampleData ? (
                        <p className="text-xs text-muted-foreground">No metrics recorded yet. Log via chat.</p>
                      ) : (
                        <div className="space-y-2">
                          {(sampleData
                            ? [
                                { metric_type: 'Weight', value: 72.5, unit: 'kg', timestamp: Date.now() - 86400000 },
                                { metric_type: 'Blood Sugar', value: 95, unit: 'mg/dL', timestamp: Date.now() },
                              ]
                            : healthMetrics.slice(-3)
                          ).map((m, i) => (
                            <div key={i} className="flex items-center justify-between text-xs">
                              <span className="text-muted-foreground capitalize">{m.metric_type}</span>
                              <span className="font-semibold">
                                {m.value} {m.unit}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Quick actions */}
                    <div className="rounded-2xl bg-white/60 backdrop-blur-md border border-white/30 p-4 shadow-sm">
                      <h3 className="text-sm font-semibold flex items-center gap-2 mb-3">
                        <Zap className="h-4 w-4 text-accent-foreground" /> Quick Actions
                      </h3>
                      <div className="space-y-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-full justify-start rounded-xl text-xs bg-white/40"
                          onClick={() => {
                            setActiveScreen('chat')
                            setTimeout(() => sendToAgent('Suggest a healthy meal for me'), 100)
                          }}
                        >
                          <Leaf className="h-3 w-3 mr-2 text-primary" /> Get Meal Suggestion
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-full justify-start rounded-xl text-xs bg-white/40"
                          onClick={() => {
                            setActiveScreen('chat')
                            setTimeout(() => sendToAgent("Give me today's summary"), 100)
                          }}
                        >
                          <Target className="h-3 w-3 mr-2 text-primary" /> Today&apos;s Summary
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* FAB */}
                <div className="fixed bottom-6 right-6 lg:bottom-8 lg:right-8 z-20">
                  <Button
                    size="lg"
                    className="rounded-full shadow-lg shadow-primary/25 h-14 w-14 p-0"
                    onClick={() => setActiveScreen('chat')}
                  >
                    <MessageSquare className="h-5 w-5" />
                  </Button>
                </div>
              </div>
            )}

            {/* ========== CHAT ========== */}
            {activeScreen === 'chat' && (
              <div className="flex flex-col h-[calc(100vh-57px)]">
                {/* Messages area */}
                <ScrollArea className="flex-1 p-4 lg:p-6">
                  <div className="max-w-2xl mx-auto space-y-4 pb-4">
                    {chatMessages.length === 0 && (
                      <div className="text-center py-16">
                        <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4">
                          <Leaf className="h-8 w-8 text-primary" />
                        </div>
                        <h3 className="text-base font-semibold mb-1">Welcome to NutriTrack</h3>
                        <p className="text-sm text-muted-foreground max-w-sm mx-auto mb-6">
                          Log meals, track water intake, get personalized meal suggestions, and monitor your health metrics through conversation.
                        </p>
                        <div className="flex flex-wrap gap-2 justify-center">
                          {['Log my breakfast', 'Suggest a healthy lunch', "How's my nutrition today?"].map((text) => (
                            <Button
                              key={text}
                              variant="outline"
                              size="sm"
                              className="rounded-xl text-xs bg-white/60 backdrop-blur border-white/30"
                              onClick={() => sendToAgent(text)}
                            >
                              {text}
                            </Button>
                          ))}
                        </div>
                      </div>
                    )}

                    {chatMessages.map((msg) => (
                      <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-[85%] rounded-2xl px-4 py-3 ${msg.role === 'user' ? 'bg-primary text-primary-foreground shadow-sm' : 'bg-white/70 backdrop-blur-md border border-white/30 shadow-sm'}`}
                        >
                          {msg.role === 'user' ? (
                            <p className="text-sm">{msg.text}</p>
                          ) : msg.data ? (
                            <AgentResponseCard data={msg.data} />
                          ) : (
                            <div className="text-sm leading-relaxed">{renderMarkdown(msg.text)}</div>
                          )}
                          <p className={`text-[10px] mt-1.5 ${msg.role === 'user' ? 'text-primary-foreground/60' : 'text-muted-foreground'}`}>
                            {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </p>
                        </div>
                      </div>
                    ))}

                    {chatLoading && (
                      <div className="flex justify-start">
                        <div className="rounded-2xl bg-white/70 backdrop-blur-md border border-white/30 px-4 py-3 shadow-sm">
                          <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Loader2 className="h-4 w-4 animate-spin text-primary" />
                            <span>Analyzing your request...</span>
                          </div>
                        </div>
                      </div>
                    )}

                    <div ref={chatEndRef} />
                  </div>
                </ScrollArea>

                {/* Quick chips + Input */}
                <div className="border-t border-white/30 bg-white/50 backdrop-blur-xl p-3 lg:px-6">
                  <div className="max-w-2xl mx-auto">
                    <div className="flex gap-2 mb-2 overflow-x-auto pb-1">
                      {[
                        { label: 'Log Water', action: 'Log 1 glass of water' },
                        { label: 'Meal Suggestion', action: 'Suggest a healthy meal for me' },
                        { label: "Today's Summary", action: "Give me today's summary" },
                      ].map((chip) => (
                        <button
                          key={chip.label}
                          onClick={() => handleQuickChip(chip.action)}
                          disabled={chatLoading}
                          className="shrink-0 text-[11px] font-medium px-3 py-1.5 rounded-full bg-white/70 border border-white/40 text-foreground hover:bg-primary/10 hover:text-primary hover:border-primary/20 transition-all duration-200 disabled:opacity-50"
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <Input
                        placeholder="Log a meal or ask for advice..."
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault()
                            sendToAgent(chatInput)
                          }
                        }}
                        disabled={chatLoading}
                        className="rounded-xl bg-white/60 border-white/30 backdrop-blur text-sm"
                      />
                      <Button
                        onClick={() => sendToAgent(chatInput)}
                        disabled={chatLoading || !chatInput.trim()}
                        className="rounded-xl shrink-0 px-4"
                      >
                        {chatLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ========== PROFILE ========== */}
            {activeScreen === 'profile' && (
              <div className="p-4 lg:p-6">
                <div className="max-w-xl mx-auto space-y-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-lg font-bold tracking-tight">Your Profile</h2>
                      <p className="text-xs text-muted-foreground">Personalize your nutrition tracking experience</p>
                    </div>
                    {profileSaved && (
                      <Badge variant="secondary" className="text-xs bg-emerald-100 text-emerald-700 border-emerald-200">Saved!</Badge>
                    )}
                  </div>

                  {/* Personal Info */}
                  <div className="rounded-2xl bg-white/60 backdrop-blur-md border border-white/30 p-5 shadow-sm space-y-4">
                    <h3 className="text-sm font-semibold flex items-center gap-2">
                      <User className="h-4 w-4 text-primary" /> Personal Information
                    </h3>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <Label className="text-xs text-muted-foreground mb-1 block">Age</Label>
                        <Input
                          type="number"
                          placeholder="25"
                          value={profile.age}
                          onChange={(e) => setProfile((prev) => ({ ...prev, age: e.target.value }))}
                          className="rounded-xl bg-white/60 border-white/30 text-sm"
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground mb-1 block">Gender</Label>
                        <select
                          value={profile.gender}
                          onChange={(e) => setProfile((prev) => ({ ...prev, gender: e.target.value }))}
                          className="w-full rounded-xl bg-white/60 border border-white/30 text-sm px-3 py-2 text-foreground"
                        >
                          <option value="">Select...</option>
                          <option value="male">Male</option>
                          <option value="female">Female</option>
                          <option value="other">Other</option>
                        </select>
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground mb-1 block">Height (cm)</Label>
                        <Input
                          type="number"
                          placeholder="170"
                          value={profile.height}
                          onChange={(e) => setProfile((prev) => ({ ...prev, height: e.target.value }))}
                          className="rounded-xl bg-white/60 border-white/30 text-sm"
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground mb-1 block">Weight (kg)</Label>
                        <Input
                          type="number"
                          placeholder="70"
                          value={profile.weight}
                          onChange={(e) => setProfile((prev) => ({ ...prev, weight: e.target.value }))}
                          className="rounded-xl bg-white/60 border-white/30 text-sm"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Health Goals */}
                  <div className="rounded-2xl bg-white/60 backdrop-blur-md border border-white/30 p-5 shadow-sm space-y-4">
                    <h3 className="text-sm font-semibold flex items-center gap-2">
                      <Target className="h-4 w-4 text-primary" /> Health Goals
                    </h3>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <Label className="text-xs text-muted-foreground mb-1 block">Target Weight (kg)</Label>
                        <Input
                          type="number"
                          placeholder="65"
                          value={profile.targetWeight}
                          onChange={(e) => setProfile((prev) => ({ ...prev, targetWeight: e.target.value }))}
                          className="rounded-xl bg-white/60 border-white/30 text-sm"
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground mb-1 block">Daily Calories</Label>
                        <Input
                          type="number"
                          placeholder="2000"
                          value={profile.calorieGoal}
                          onChange={(e) => setProfile((prev) => ({ ...prev, calorieGoal: e.target.value }))}
                          className="rounded-xl bg-white/60 border-white/30 text-sm"
                        />
                      </div>
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground mb-1 block">Activity Level</Label>
                      <select
                        value={profile.activityLevel}
                        onChange={(e) => setProfile((prev) => ({ ...prev, activityLevel: e.target.value }))}
                        className="w-full rounded-xl bg-white/60 border border-white/30 text-sm px-3 py-2 text-foreground"
                      >
                        <option value="sedentary">Sedentary</option>
                        <option value="light">Lightly Active</option>
                        <option value="moderate">Moderately Active</option>
                        <option value="active">Very Active</option>
                        <option value="extreme">Extremely Active</option>
                      </select>
                    </div>
                  </div>

                  {/* Dietary Preferences */}
                  <div className="rounded-2xl bg-white/60 backdrop-blur-md border border-white/30 p-5 shadow-sm space-y-4">
                    <h3 className="text-sm font-semibold flex items-center gap-2">
                      <Leaf className="h-4 w-4 text-primary" /> Dietary Preferences
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {dietaryOptions.map((opt) => {
                        const isActive = Array.isArray(profile.dietaryPreferences) && profile.dietaryPreferences.includes(opt)
                        return (
                          <button
                            key={opt}
                            onClick={() => toggleDietPref(opt)}
                            className={`text-xs font-medium px-3 py-1.5 rounded-full border transition-all duration-200 ${isActive ? 'bg-primary text-primary-foreground border-primary shadow-sm' : 'bg-white/60 border-white/40 text-foreground hover:border-primary/30'}`}
                          >
                            {opt}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* Allergies */}
                  <div className="rounded-2xl bg-white/60 backdrop-blur-md border border-white/30 p-5 shadow-sm space-y-4">
                    <h3 className="text-sm font-semibold flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 text-amber-500" /> Allergies
                    </h3>
                    <div className="flex gap-2">
                      <Input
                        placeholder="Add allergen..."
                        value={allergyInput}
                        onChange={(e) => setAllergyInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            addAllergy()
                          }
                        }}
                        className="rounded-xl bg-white/60 border-white/30 text-sm"
                      />
                      <Button
                        variant="outline"
                        size="sm"
                        className="rounded-xl shrink-0"
                        onClick={addAllergy}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    {Array.isArray(profile.allergies) && profile.allergies.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {profile.allergies.map((a) => (
                          <Badge
                            key={a}
                            variant="secondary"
                            className="text-xs cursor-pointer hover:bg-destructive/10 hover:text-destructive transition-colors"
                            onClick={() => removeAllergy(a)}
                          >
                            {a}
                            <X className="h-2.5 w-2.5 ml-1" />
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Health Metric Tracking */}
                  <div className="rounded-2xl bg-white/60 backdrop-blur-md border border-white/30 p-5 shadow-sm space-y-4">
                    <h3 className="text-sm font-semibold flex items-center gap-2">
                      <Activity className="h-4 w-4 text-primary" /> Health Metric Tracking
                    </h3>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <Label className="text-sm">Track Weight</Label>
                        <Switch
                          checked={profile.trackWeight}
                          onCheckedChange={(v) => setProfile((prev) => ({ ...prev, trackWeight: v }))}
                        />
                      </div>
                      <div className="flex items-center justify-between">
                        <Label className="text-sm">Track Blood Sugar</Label>
                        <Switch
                          checked={profile.trackBloodSugar}
                          onCheckedChange={(v) => setProfile((prev) => ({ ...prev, trackBloodSugar: v }))}
                        />
                      </div>
                      <div className="flex items-center justify-between">
                        <Label className="text-sm">Track Blood Pressure</Label>
                        <Switch
                          checked={profile.trackBloodPressure}
                          onCheckedChange={(v) => setProfile((prev) => ({ ...prev, trackBloodPressure: v }))}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Save */}
                  <Button onClick={saveProfile} className="w-full rounded-xl shadow-md shadow-primary/20">
                    Save Profile
                  </Button>

                  <div className="h-8" />
                </div>
              </div>
            )}
          </main>
        </div>
      </div>
    </PageErrorBoundary>
  )
}
