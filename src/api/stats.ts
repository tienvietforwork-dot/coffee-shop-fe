import apiClient from './client'

/* app-stats API (routed by nginx-gateway: /api/stats/* -> app-stats). Contract expected by the admin UI. */

export interface StatsSummary {
  orders: number
  revenue: number
  discount: number
  avgOrderValue: number
  customers: number
  cancelRate: number
}

export interface RevenuePoint { date: string; orders: number; revenue: number; discount: number }
export interface TopCoffee { coffeeId: number; name: string; quantity: number; revenue: number }
export interface ChannelStat { channel: string; orders: number; revenue: number }
export interface HourStat { hour: number; orders: number }
export interface CoffeeCategory { id: number; name: string }
export interface StatsSavedView {
  id: number
  name: string
  from: string
  to: string
  granularity: 'day' | 'week' | 'month'
  channel?: string | null
  orderType?: string | null
  categoryId?: number | null
  topN: number
  createdAt?: string
  updatedAt?: string
}
export interface StatsSavedViewRequest extends Omit<StatsSavedView, 'id' | 'createdAt' | 'updatedAt'> {}
export interface StatsDailySnapshot {
  date: string
  orders: number
  revenue: number
  averageOrderValue: number
  customers: number
  cancelledOrders: number
  cancelRate: number
  generatedAt: string
}

const base = '/stats'
export interface StatsFilters { channel?: string; orderType?: string }
const range = (from: string, to: string, filters: StatsFilters = {}) => ({ params: { from, to, ...filters } })

export const statsApi = {
  summary: (from: string, to: string, filters: StatsFilters = {}) => apiClient.get<StatsSummary>(`${base}/summary`, range(from, to, filters)).then((r) => r.data),
  revenue: (from: string, to: string, granularity: 'day' | 'week' | 'month', filters: StatsFilters = {}) => apiClient.get<RevenuePoint[]>(`${base}/revenue`, { ...range(from, to, filters), params: { from, to, granularity, ...filters } }).then((r) => r.data),
  topCoffees: (from: string, to: string, categoryId: number | undefined, limit: number, filters: StatsFilters = {}) => apiClient.get<TopCoffee[]>(`${base}/top-coffees`, { ...range(from, to, filters), params: { from, to, categoryId, limit, ...filters } }).then((r) => r.data),
  channels: (from: string, to: string, filters: StatsFilters = {}) => apiClient.get<ChannelStat[]>(`${base}/channels`, range(from, to, filters)).then((r) => r.data),
  hours: (from: string, to: string, filters: StatsFilters = {}) => apiClient.get<HourStat[]>(`${base}/hours`, range(from, to, filters)).then((r) => r.data),
  categories: () => apiClient.get<CoffeeCategory[]>(`${base}/coffee-categories`).then((r) => r.data),
  savedViews: (query?: string) => apiClient.get<StatsSavedView[]>(`${base}/saved-views`, { params: query ? { q: query } : undefined }).then((r) => r.data),
  createSavedView: (body: StatsSavedViewRequest) => apiClient.post<StatsSavedView>(`${base}/saved-views`, body).then((r) => r.data),
  updateSavedView: (id: number, body: StatsSavedViewRequest) => apiClient.put<StatsSavedView>(`${base}/saved-views/${id}`, body).then((r) => r.data),
  deleteSavedView: (id: number) => apiClient.delete<void>(`${base}/saved-views/${id}`).then((r) => r.data),
  dailySnapshots: (from: string, to: string) => apiClient.get<StatsDailySnapshot[]>(`${base}/daily-snapshots`, { params: { from, to } }).then((r) => r.data),
  rebuildDailySnapshot: (date: string) => apiClient.post<StatsDailySnapshot>(`${base}/daily-snapshots/rebuild`, undefined, { params: { date } }).then((r) => r.data),
}
