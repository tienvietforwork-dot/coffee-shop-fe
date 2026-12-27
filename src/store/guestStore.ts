import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface GuestState {
  /** Server-side cart session (carts.session_code). */
  cartCode: string | null
  /** Table QR the guest scanned, if ordering at a table. */
  tableQr: string | null
  tableNo: string | null
  /** Orders placed from this browser, newest first – for "Đơn của tôi". */
  orders: { code: string; at: string }[]
  /** Voucher picked in the cart, carried to checkout. */
  voucherCode: string | null
  /** Last contact details, pre-filled at checkout. */
  name: string
  phone: string
  /** email nhận thông báo đơn (không bắt buộc) */
  email: string
  /** Recommendation attribution retained until this cart is checked out. */
  recommendationAttributions: { cartCode: string; ruleId: number; coffeeId: number; impressionId: string }[]
  placementAttributions: { cartCode: string; placementId: number; coffeeId: number; impressionId: string }[]
  setCart: (code: string | null) => void
  setTable: (qr: string | null, no: string | null) => void
  addOrder: (code: string) => void
  setContact: (name: string, phone: string) => void
  setVoucher: (code: string | null) => void
  setEmail: (email: string) => void
  addRecommendationAttributions: (cartCode: string, items: { ruleId: number; coffeeId: number; impressionId: string }[]) => void
  addPlacementAttributions: (cartCode: string, items: { placementId: number; coffeeId: number; impressionId: string }[]) => void
  clearRecommendationAttributions: () => void
  /** phiên chat với chatbot (lịch sử lưu ở server theo mã này) */
  chatSession: string | null
  setChatSession: (code: string | null) => void
}

export const useGuestStore = create<GuestState>()(
  persist(
    (set) => ({
      cartCode: null,
      tableQr: null,
      tableNo: null,
      orders: [],
      voucherCode: null,
      name: '',
      phone: '',
      email: '',
      recommendationAttributions: [],
      placementAttributions: [],
      setCart: (cartCode) => set({ cartCode }),
      setTable: (tableQr, tableNo) => set({ tableQr, tableNo }),
      addOrder: (code) =>
        set((s) => ({ orders: [{ code, at: new Date().toISOString() }, ...s.orders.filter((o) => o.code !== code)].slice(0, 20) })),
      setContact: (name, phone) => set({ name, phone }),
      setVoucher: (voucherCode) => set({ voucherCode }),
      setEmail: (email) => set({ email }),
      addRecommendationAttributions: (cartCode, items) => set((state) => {
        const merged = [...(state.recommendationAttributions ?? [])]
        for (const item of items) {
          const entry = { cartCode, ...item }
          if (!merged.some(x => x.cartCode === cartCode && x.ruleId === item.ruleId && x.coffeeId === item.coffeeId && x.impressionId === item.impressionId)) merged.push(entry)
        }
        return { recommendationAttributions: merged.slice(-100) }
      }),
      addPlacementAttributions: (cartCode, items) => set((state) => {
        const merged = [...(state.placementAttributions ?? [])]
        for (const item of items) {
          const entry = { cartCode, ...item }
          if (!merged.some(x => x.cartCode === cartCode && x.placementId === item.placementId && x.coffeeId === item.coffeeId && x.impressionId === item.impressionId)) merged.push(entry)
        }
        return { placementAttributions: merged.slice(-100) }
      }),
      clearRecommendationAttributions: () => set({ recommendationAttributions: [] }),
      chatSession: null,
      setChatSession: (chatSession) => set({ chatSession }),
    }),
    { name: 'coffeeholic-guest' },
  ),
)
