import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { publicApi } from '@/api/public'
import type { GeoPoint } from '@/api/types'
import { useDebounced } from '@/lib/useDebounced'
import { isCompleteVnAddress, unitKey } from '@/lib/vnAddress'

export interface LatLng { lat: number; lng: number }

const HANOI: LatLng = { lat: 21.0285, lng: 105.8542 }
const PIN = L.divIcon({
  className: '',
  html: '<div style="width:30px;height:30px;transform:translate(-50%,-100%);position:absolute"><svg viewBox="0 0 24 24" width="30" height="30"><path fill="#d4380d" stroke="#fff" stroke-width="1.5" d="M12 2C8 2 5 5 5 9c0 5 7 13 7 13s7-8 7-13c0-4-3-7-7-7z"/><circle cx="12" cy="9" r="2.6" fill="#fff"/></svg></div>',
  iconSize: [0, 0],
})
/** hai phần cuối (phường, tỉnh): khách chỉ sửa số nhà thì không dời điểm đã chấm */
const areaOf = (a?: string) => (a ?? '').split(',').slice(-2).map((s) => unitKey(s.trim())).join('|')

/**
 * Bản đồ nhỏ dưới ô địa chỉ: khách gõ xong địa chỉ thì bản đồ tự định vị để xác nhận; khách chấm / kéo ghim trên bản đồ
 * thì tự điền địa chỉ ({@code onAddress} nhận chữ bản đồ trả về). Điểm cuối cùng qua {@code onPoint} để lưu kèm địa chỉ.
 */
export function AddressMapPicker({ address, point, onPoint, onAddress, height = 220 }: {
  address?: string; point?: LatLng | null; onPoint: (p: LatLng) => void; onAddress: (raw: string) => void; height?: number
}) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const marker = useRef<L.Marker | null>(null)
  const [note, setNote] = useState<{ text: string; warn?: boolean } | null>(null)
  // địa chỉ do bản đồ điền vào: không tra lại; khu vực lúc khách chấm điểm: chỉ sửa số nhà thì giữ điểm
  const fromMap = useRef<'pending' | string | null>(null)
  const pinnedArea = useRef<string | null>(point ? areaOf(address) : null)
  const handlers = useRef({ onPoint, onAddress })
  handlers.current = { onPoint, onAddress }

  const { data: shop } = useQuery({ queryKey: ['delivery-settings-public'], queryFn: publicApi.deliverySettings, staleTime: 5 * 60_000 })
  const { data: shopPoint } = useQuery({
    queryKey: ['geocode', shop?.shopAddress], queryFn: () => publicApi.geocode(shop!.shopAddress), enabled: !!shop?.shopAddress && !point,
    staleTime: Infinity, retry: false,
  })

  const show = (p: LatLng, zoom = 17) => {
    const m = map.current
    if (!m) return
    if (!marker.current) {
      marker.current = L.marker([p.lat, p.lng], { icon: PIN, draggable: true }).addTo(m)
      marker.current.on('dragend', () => { const ll = marker.current!.getLatLng(); pick({ lat: ll.lat, lng: ll.lng }) })
    } else marker.current.setLatLng([p.lat, p.lng])
    m.invalidateSize({ pan: false })
    m.setView([p.lat, p.lng], Math.max(m.getZoom(), zoom), { animate: false })
  }

  /** khách chấm / kéo ghim: lưu điểm, hỏi bản đồ địa chỉ ở điểm đó để tự điền */
  const pick = async (p: LatLng) => {
    show(p, 16)
    handlers.current.onPoint(p)
    setNote({ text: 'Đang tìm địa chỉ ở điểm này…' })
    try {
      const r = await publicApi.reverseGeocode(p.lat, p.lng)
      if (r.address) {
        fromMap.current = 'pending'
        handlers.current.onAddress(r.address)
        setNote({ text: 'Đã điền địa chỉ theo điểm bạn chọn — kiểm tra lại số nhà' })
      } else setNote({ text: 'Đã ghim điểm giao. Bản đồ chưa có tên đường ở đây, bạn gõ số nhà / đường nhé', warn: true })
    } catch {
      setNote({ text: 'Đã ghim điểm giao (chưa tra được địa chỉ, bạn gõ giúp nhé)', warn: true })
    }
  }

  useEffect(() => {
    if (!box.current) return
    const start = point ?? HANOI
    const m = L.map(box.current, { scrollWheelZoom: false, zoomControl: true }).setView([start.lat, start.lng], point ? 17 : 12)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(m)
    m.on('click', (e: L.LeafletMouseEvent) => { pinnedArea.current = null; pick({ lat: e.latlng.lat, lng: e.latlng.lng }) })
    map.current = m
    if (point) show(point)
    // trong Modal: khung chỉ có kích thước thật sau hiệu ứng mở — đo lại rồi căn ghim vào giữa
    const refit = () => {
      m.invalidateSize({ pan: false })
      if (marker.current) m.setView(marker.current.getLatLng(), m.getZoom(), { animate: false })
    }
    const ro = new ResizeObserver(refit)
    ro.observe(box.current)
    const t = setTimeout(refit, 350)
    return () => { clearTimeout(t); ro.disconnect(); m.remove(); map.current = null; marker.current = null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // chưa có điểm: đưa bản đồ về quanh quán
  useEffect(() => {
    if (!point && !marker.current && shopPoint && map.current) map.current.setView([shopPoint.lat, shopPoint.lng], 14)
  }, [shopPoint, point])

  // địa chỉ khách gõ (đủ phường, tỉnh): tự định vị
  const typed = useDebounced(isCompleteVnAddress(address) ? address!.trim() : '', 700)
  useEffect(() => {
    if (!typed) return
    if (fromMap.current === 'pending' || fromMap.current === typed) { // chữ do bản đồ điền: giữ điểm đã chấm
      fromMap.current = typed
      pinnedArea.current = areaOf(typed)
      return
    }
    if (pinnedArea.current && pinnedArea.current === areaOf(typed) && marker.current) return // chỉ sửa số nhà
    let alive = true
    publicApi.geocode(typed).then((g: GeoPoint | null) => {
      if (!alive) return
      if (!g) { setNote({ text: 'Chưa thấy địa chỉ này trên bản đồ — chấm vào bản đồ để chọn điểm giao', warn: true }); return }
      show(g, g.precision === 'ADDRESS' ? 17 : 15)
      handlers.current.onPoint({ lat: g.lat, lng: g.lng })
      pinnedArea.current = null
      setNote(g.precision === 'ADDRESS'
        ? { text: 'Bản đồ đã định vị địa chỉ — đúng chỗ chưa? Sai thì kéo ghim tới đúng nhà' }
        : { text: `Chỉ định vị được ${g.precision === 'WARD' ? 'phường / xã' : 'tỉnh / thành'} — kéo ghim tới đúng nhà bạn`, warn: true })
    }).catch(() => alive && setNote({ text: 'Bản đồ đang bận — chấm vào bản đồ để chọn điểm giao', warn: true }))
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typed])

  return (
    <div className="g-map-pick">
      <div ref={box} style={{ height }} />
      <div className={`g-map-pick-note ${note?.warn ? 'is-warn' : ''}`}>
        {note?.text ?? 'Gõ địa chỉ để bản đồ tự định vị, hoặc chấm vào bản đồ để chọn điểm giao'}
      </div>
    </div>
  )
}
