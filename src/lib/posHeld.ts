import { useSyncExternalStore } from 'react'
import type { PaymentMethod } from '@/api/types'

/**
 * Đơn chờ ở quầy: khách mang về / giao hàng đã gọi xong nhưng chưa thanh toán được (đi rút tiền, chờ chuyển
 * khoản…) → thu ngân lưu tạm giỏ thành một tab, gọi cho khách sau, rồi mở lại tab đó để thu tiền & tạo đơn.
 * Chỉ là bản nháp trên máy quầy (localStorage): chưa tạo đơn, chưa trừ nguyên liệu, chưa giữ voucher.
 */
export interface HeldLine { key: string; coffeeId?: number; bundleId?: number; name: string; price: number; quantity: number }
export interface HeldCart {
  id: string
  kind: 'TAKE_AWAY' | 'DELIVERY'
  /** tên gọi ở tab: tên / SĐT khách hoặc "Khách 3" */
  label: string
  lines: HeldLine[]
  total: number
  customerPhone?: string
  customerName?: string
  address?: string
  note?: string
  voucher?: string
  payment: PaymentMethod
  paidNow: boolean
  heldAt: string
}

/**
 * Giỏ đang gọi mang sang màn order khác: mở lại đơn chờ, hoặc khách đổi ý (mang về ↔ giao hàng ↔ tại bàn).
 * id / label có khi giỏ đến từ một đơn chờ (lưu chờ lại thì giữ tên tab cũ).
 */
export type CartDraft = Omit<HeldCart, 'id' | 'heldAt' | 'kind' | 'label' | 'total'> & { id?: string; label?: string }

const KEY = 'coffeeholic.pos.held'
const listeners = new Set<() => void>()
let cache: HeldCart[] | null = null

function read(): HeldCart[] {
  if (cache) return cache
  try {
    cache = JSON.parse(localStorage.getItem(KEY) ?? '[]') as HeldCart[]
  } catch {
    cache = []
  }
  return cache
}

function write(next: HeldCart[]) {
  cache = next
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* private mode: chỉ giữ trong phiên */ }
  listeners.forEach((l) => l())
}

if (typeof window !== 'undefined') {
  // tab / cửa sổ khác của cùng máy quầy lưu hoặc mở đơn chờ
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return
    cache = null
    listeners.forEach((l) => l())
  })
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => { listeners.delete(l) }
}

export const useHeldCarts = () => useSyncExternalStore(subscribe, read)

/** Lưu giỏ thành đơn chờ (thêm mới, hoặc ghi đè khi cùng id). */
export function holdCart(cart: Omit<HeldCart, 'id' | 'heldAt' | 'label'> & { id?: string; label?: string }): HeldCart {
  const list = read()
  const id = cart.id ?? `h${Date.now().toString(36)}`
  const label = cart.label?.trim() || cart.customerName?.trim() || cart.customerPhone?.trim() || nextGuestLabel(list)
  const held: HeldCart = { ...cart, id, label, heldAt: new Date().toISOString() }
  write([...list.filter((h) => h.id !== id), held])
  return held
}

/** Lấy đơn chờ ra để gọi tiếp (xóa khỏi danh sách). */
export function takeHeld(id: string): HeldCart | undefined {
  const list = read()
  const held = list.find((h) => h.id === id)
  if (held) write(list.filter((h) => h.id !== id))
  return held
}

export function dropHeld(id: string) {
  write(read().filter((h) => h.id !== id))
}

function nextGuestLabel(list: HeldCart[]) {
  const used = new Set(list.map((h) => h.label))
  let n = 1
  while (used.has(`Khách ${n}`)) n++
  return `Khách ${n}`
}
