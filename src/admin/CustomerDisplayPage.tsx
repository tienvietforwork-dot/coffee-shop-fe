import { useEffect, useState } from 'react'
import dayjs from 'dayjs'
import { useDisplayFeed } from '@/lib/customerDisplay'
import { money } from '@/lib/format'
import './customerDisplay.css'

const THANKS_SECONDS = 10

/**
 * Màn hình khách ở quầy: hóa đơn đang order (món, giảm giá, tổng) do màn order tại quầy gửi sang.
 * Tự vào toàn màn hình; trình duyệt chặn thì hiện lớp "chạm để toàn màn hình".
 */
export function CustomerDisplayPage() {
  const state = useDisplayFeed()
  const [full, setFull] = useState(!!document.fullscreenElement)
  const [now, setNow] = useState(dayjs())
  const [thanksDone, setThanksDone] = useState(false)

  useEffect(() => {
    document.title = 'Màn hình khách · Coffeeholic'
    const goFull = () => { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => undefined) }
    goFull()
    const onChange = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onChange)
    // trình duyệt chỉ cho toàn màn hình sau một thao tác: lần chạm / phím đầu tiên
    window.addEventListener('pointerdown', goFull)
    window.addEventListener('keydown', goFull)
    const t = setInterval(() => setNow(dayjs()), 15_000)
    return () => {
      document.removeEventListener('fullscreenchange', onChange)
      window.removeEventListener('pointerdown', goFull)
      window.removeEventListener('keydown', goFull)
      clearInterval(t)
    }
  }, [])

  // "Cảm ơn" hiện một lúc rồi về màn chào
  useEffect(() => {
    setThanksDone(false)
    if (state.mode !== 'thanks') return
    const t = setTimeout(() => setThanksDone(true), THANKS_SECONDS * 1000)
    return () => clearTimeout(t)
  }, [state])

  const view = state.mode === 'thanks' && thanksDone ? { mode: 'idle' as const } : state

  return (
    <div className="cd">
      <header className="cd-head">
        <div className="cd-brand">☕ <b>Coffeeholic</b></div>
        <div className="cd-clock">{now.format('HH:mm')} · {now.format('DD/MM/YYYY')}</div>
      </header>

      {view.mode === 'idle' && (
        <main className="cd-center">
          <div className="cd-hello">Xin chào quý khách</div>
          <div className="cd-sub">Hóa đơn của bạn sẽ hiện ở đây khi nhân viên gọi món</div>
        </main>
      )}

      {view.mode === 'thanks' && (
        <main className="cd-center">
          <div className="cd-check">✓</div>
          <div className="cd-hello">Cảm ơn quý khách!</div>
          <div className="cd-sub">{view.title} · Số thứ tự của bạn</div>
          <div className="cd-no">{view.code}</div>
          <div className="cd-thanks-total">{money(view.total)}</div>
          <div className="cd-sub">{view.paid ? 'Đã thanh toán' : 'Thanh toán khi nhận / khi rời bàn'}</div>
        </main>
      )}

      {view.mode === 'order' && (
        <main className="cd-order">
          <section className="cd-items">
            <h1>{view.title}{view.customerName ? <span> · {view.customerName}</span> : null}</h1>
            {view.sent?.map((o) => (
              <div key={o.code} className="cd-round">
                <div className="cd-round-head">Đã gọi · {o.code} · {o.status}</div>
                {o.items.map((i, k) => (
                  <div key={k} className="cd-line is-sent"><span>{i.quantity} × {i.name}</span><span>{money(i.amount)}</span></div>
                ))}
              </div>
            ))}
            {view.sent?.length && view.lines.length ? <div className="cd-round-head">Gọi thêm</div> : null}
            {view.lines.map((l, k) => (
              <div key={k} className="cd-line">
                <span className="cd-qty">{l.quantity}×</span>
                <span className="cd-name">{l.combo && <em>Combo</em>}{l.name}<small>{money(l.price)}</small></span>
                <span className="cd-amt">{money(l.price * l.quantity)}</span>
              </div>
            ))}
            {!view.lines.length && !view.sent?.length && <div className="cd-sub">Đang chờ gọi món…</div>}
          </section>
          <aside className="cd-sum">
            {view.rows.map((r, k) => (
              <div key={k} className={`cd-row${r.tone ? ` is-${r.tone}` : ''}`}>
                <span>{r.label}</span><span>{r.tone === 'discount' ? '−' : ''}{r.tone === 'warn' ? '' : money(r.amount)}</span>
              </div>
            ))}
            {view.lines.length > 0 && (
              <div className="cd-total"><span>{view.totalLabel}</span><b>{money(view.total)}</b></div>
            )}
            {view.due != null && view.due > 0 && (
              <div className="cd-total is-due"><span>Cần thanh toán</span><b>{money(view.due)}</b></div>
            )}
          </aside>
        </main>
      )}

      {!full && (
        <button className="cd-full-hint" onClick={() => document.documentElement.requestFullscreen?.().catch(() => undefined)}>
          Chạm vào màn hình để hiển thị toàn màn hình
        </button>
      )}
    </div>
  )
}
