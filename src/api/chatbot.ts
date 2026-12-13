import apiClient from './client'
import { download } from './core'

/** Chatbot: khung chat của khách (/public/chat) và màn Quản lý chatbot (/chatbot/*) — app-core. */

export type ChatSource = 'AI' | 'FAQ' | 'ORDER' | 'MENU' | 'FALLBACK'
export interface ChatCoffeeCard { id: number; name: string; imageUrl?: string; price: number; salePrice?: number | null; available: boolean }
export interface ChatOrderCard { orderCode: string; status: string; statusText: string; totalAmount: number; summary: string }
export interface ChatItem {
  id: number; role: 'USER' | 'BOT'; content: string; source?: ChatSource; createdAt: string
  coffees: ChatCoffeeCard[]; order?: ChatOrderCard | null
  /** khách đã đánh giá: 1 hữu ích, -1 chưa hữu ích */
  rating?: 1 | -1 | null
}
export interface ChatReply { sessionCode: string; mode: 'AI' | 'FAQ'; reply: ChatItem }
export interface ChatHistory { sessionCode?: string; mode: 'AI' | 'FAQ'; messages: ChatItem[]; suggestions: string[] }

export interface ChatbotFaq {
  id: number; question: string; answer: string; keywords?: string; category?: string; active: boolean
  sortOrder: number; hitCount: number; updatedAt?: string; updatedBy?: string
}
export type ChatbotFaqPayload = Pick<ChatbotFaq, 'question' | 'answer' | 'keywords' | 'category' | 'active' | 'sortOrder'>
export interface ConversationSummary {
  sessionCode: string; customerId?: number; customerName?: string; startedAt: string; lastAt: string
  userMessages: number; botMessages: number; firstQuestion: string; flagged: number; sources: Record<string, number>
}
export interface ChatMessageRow {
  id: number; role: 'USER' | 'BOT'; content: string; source?: ChatSource; faqId?: number; orderCode?: string
  coffeeIds: number[]; flagged: boolean; flagNote?: string; rating?: 1 | -1 | null; addedToCart: boolean; inputTokens?: number; outputTokens?: number; createdAt: string
}
export interface ChatbotStats {
  mode: 'AI' | 'FAQ'; model: string; conversations: number; userMessages: number; botMessages: number
  bySource: Record<string, number>; answeredRate: number; flagged: number; suggestedCoffees: number; orderLookups: number
  liked: number; disliked: number; suggestionMessages: number; addedToCart: number; ordered: number; conversionRate: number
  inputTokens: number; outputTokens: number; estimatedCostUsd: number
  topFaqs: { label: string; count: number }[]; topQuestions: { label: string; count: number }[]; byHour: { label: string; count: number }[]
}

export interface FaqSuggestion {
  id: number; question: string; askCount: number; reason: 'FALLBACK' | 'FLAGGED' | 'DISLIKED'
  firstAsked: string; lastAsked: string; status: string; faqId?: number
}

const get = <T,>(url: string, params?: object) => apiClient.get<T>(url, { params }).then((r) => r.data)

export const chatbotApi = {
  // khách
  history: (sessionCode?: string | null) => get<ChatHistory>('/public/chat', { sessionCode: sessionCode || undefined }),
  send: (sessionCode: string | null, message: string) =>
    apiClient.post<ChatReply>('/public/chat', { sessionCode, message }).then((r) => r.data),
  clear: (sessionCode: string) => apiClient.delete(`/public/chat/${sessionCode}`),
  rate: (id: number, sessionCode: string, rating: 1 | -1 | null) => apiClient.post(`/public/chat/messages/${id}/rating`, { sessionCode, rating }),
  added: (id: number, sessionCode: string, cartCode?: string | null) => apiClient.post(`/public/chat/messages/${id}/added`, { sessionCode, cartCode }),

  // quản lý
  faqs: () => get<ChatbotFaq[]>('/chatbot/faqs'),
  createFaq: (b: ChatbotFaqPayload) => apiClient.post<ChatbotFaq>('/chatbot/faqs', b).then((r) => r.data),
  updateFaq: (id: number, b: ChatbotFaqPayload) => apiClient.put<ChatbotFaq>(`/chatbot/faqs/${id}`, b).then((r) => r.data),
  deleteFaq: (id: number) => apiClient.delete(`/chatbot/faqs/${id}`),
  conversations: (p: { from: string; to: string; keyword?: string; flagged?: boolean }) => get<ConversationSummary[]>('/chatbot/conversations', p),
  conversation: (sessionCode: string) => get<ChatMessageRow[]>(`/chatbot/conversations/${sessionCode}`),
  flag: (id: number, flagged: boolean, note?: string) =>
    apiClient.patch<ChatMessageRow>(`/chatbot/messages/${id}/flag`, { flagged, note }).then((r) => r.data),
  stats: (p: { from: string; to: string }) => get<ChatbotStats>('/chatbot/stats', p),
  suggestions: () => get<FaqSuggestion[]>('/chatbot/suggestions'),
  acceptSuggestion: (id: number, b: ChatbotFaqPayload) => apiClient.post<ChatbotFaq>(`/chatbot/suggestions/${id}/accept`, b).then((r) => r.data),
  ignoreSuggestion: (id: number) => apiClient.post(`/chatbot/suggestions/${id}/ignore`),
  refreshSuggestions: (days = 30) => apiClient.post<{ newSuggestions: number; updatedSuggestions: number; deletedMessages: number }>('/chatbot/suggestions/refresh', null, { params: { days } }).then((r) => r.data),
  exportConversations: (p: { from: string; to: string }) => download('/chatbot/conversations.xlsx', p),
}

export const CHAT_SOURCE: Record<ChatSource, { text: string; color: string }> = {
  AI: { text: 'AI', color: 'purple' }, FAQ: { text: 'Câu hỏi thường gặp', color: 'blue' }, ORDER: { text: 'Tra đơn', color: 'cyan' },
  MENU: { text: 'Tìm món', color: 'green' }, FALLBACK: { text: 'Chưa hiểu', color: 'red' },
}
