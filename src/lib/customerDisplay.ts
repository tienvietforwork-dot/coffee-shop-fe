import { useEffect, useState } from 'react'

/**
 * Màn hình khách (màn phụ quay về phía khách ở quầy): màn order tại quầy gửi hóa đơn đang làm sang cửa sổ
 * /customer-display qua BroadcastChannel — cùng trình duyệt, cùng máy, không qua server.
 * Bản mới nhất cũng lưu localStorage để cửa sổ mở sau vẫn thấy ngay.
 */
export interface DisplayLine { name: string; quantity: number; price: number; combo?: boolean }
export interface DisplayRow { label: string; amount: number; tone?: 'discount' | 'warn' }

export type DisplayState =
  | { mode: 'idle' }
  | {
      mode: 'order'
      /** "Bàn 5" / "Mang về" / "Giao hàng" */
      title: string
      lines: DisplayLine[]
      /** các lượt đã gửi của bàn (chỉ đọc) */
      sent?: { code: string; status: string; items: { name: string; quantity: number; amount: number }[] }[]
      rows: DisplayRow[]
      total: number
      totalLabel: string
      /** bàn: số tiền còn phải trả của các lượt đã gọi */
      due?: number
      customerName?: string
    }
  | { mode: 'thanks'; code: string; total: number; paid: boolean; title: string }

const CHANNEL = 'coffeeholic-customer-display'
const KEY = 'coffeeholic.customerDisplay'
let channel: BroadcastChannel | null = null
const ch = () => {
  if (typeof BroadcastChannel === 'undefined') return null
  if (!channel) channel = new BroadcastChannel(CHANNEL)
  return channel
}

/** Gửi trạng thái hóa đơn sang màn hình khách. */
export function publishDisplay(state: DisplayState) {
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* private mode */ }
  ch()?.postMessage(state)
}

function lastState(): DisplayState {
  try {
    const s = localStorage.getItem(KEY)
    return s ? (JSON.parse(s) as DisplayState) : { mode: 'idle' }
  } catch {
    return { mode: 'idle' }
  }
}

/** Màn hình khách: nhận trạng thái mới nhất (BroadcastChannel, dự phòng sự kiện storage). */
export function useDisplayFeed() {
  const [state, setState] = useState<DisplayState>(lastState)
  useEffect(() => {
    const c = ch()
    const onMsg = (e: MessageEvent<DisplayState>) => setState(e.data)
    const onStorage = (e: StorageEvent) => { if (e.key === KEY) setState(lastState()) }
    c?.addEventListener('message', onMsg)
    window.addEventListener('storage', onStorage)
    return () => {
      c?.removeEventListener('message', onMsg)
      window.removeEventListener('storage', onStorage)
    }
  }, [])
  return state
}

type ScreenDetailed = { left: number; top: number; width: number; height: number; isPrimary: boolean }

/**
 * Mở cửa sổ màn hình khách. Có nhiều màn hình (Chrome/Edge, khi được cấp quyền quản lý cửa sổ) thì mở
 * phủ kín màn phụ; trang đó tự vào toàn màn hình.
 */
export async function openCustomerDisplay() {
  let s: { left: number; top: number; width: number; height: number } = {
    left: 0, top: 0, width: window.screen.availWidth, height: window.screen.availHeight,
  }
  const w = window as unknown as { getScreenDetails?: () => Promise<{ screens: ScreenDetailed[] }> }
  // mở popup TRƯỚC await để không mất "user gesture" (trình duyệt chặn popup sau await)
  const popup = window.open('/customer-display', 'coffeeholic-customer-display',
    `popup,left=${s.left},top=${s.top},width=${s.width},height=${s.height}`)
  if (!popup) return false
  if (w.getScreenDetails) {
    try {
      const details = await w.getScreenDetails()
      const other = details.screens.find((x) => !x.isPrimary) ?? details.screens[0]
      s = { left: other.left, top: other.top, width: other.width, height: other.height }
      popup.moveTo(s.left, s.top)
      popup.resizeTo(s.width, s.height)
    } catch { /* không cấp quyền: giữ màn hiện tại */ }
  }
  popup.focus()
  return true
}
