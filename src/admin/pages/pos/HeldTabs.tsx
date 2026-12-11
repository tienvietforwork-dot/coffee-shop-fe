import { useEffect, useState } from 'react'
import { Popconfirm, Tooltip } from 'antd'
import { CarOutlined, ClockCircleOutlined, CloseOutlined, ShoppingOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { dropHeld, useHeldCarts, type HeldCart } from '@/lib/posHeld'
import { money } from '@/lib/format'

/** Dải tab đơn chờ thanh toán: bấm để mở lại giỏ, × để bỏ. */
export function HeldTabs({ onOpen, title = 'Đơn chờ thanh toán' }: { onOpen: (h: HeldCart) => void; title?: string }) {
  const held = useHeldCarts()
  // cập nhật "chờ x phút" mỗi phút
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 60_000)
    return () => clearInterval(t)
  }, [])
  if (!held.length) return null
  return (
    <div className="a-held">
      <span className="a-held-title">{title} <b>{held.length}</b></span>
      {held.map((h) => {
        const mins = dayjs().diff(dayjs(h.heldAt), 'minute')
        const cups = h.lines.reduce((n, l) => n + l.quantity, 0)
        return (
          <div key={h.id} className={`a-held-tab${mins >= 15 ? ' is-late' : ''}`}>
            <Tooltip title={`${cups} món · ${h.lines.map((l) => `${l.quantity}× ${l.name}`).join(', ')}${h.note ? ` · ${h.note}` : ''}`}>
              <button className="a-held-open" onClick={() => onOpen(h)}>
                {h.kind === 'DELIVERY' ? <CarOutlined /> : <ShoppingOutlined />}
                <span className="a-held-label">{h.label}</span>
                <b>{money(h.total)}</b>
                <span className="a-held-time"><ClockCircleOutlined /> {mins < 1 ? 'vừa xong' : `${mins} phút`}</span>
              </button>
            </Tooltip>
            <Popconfirm title={`Bỏ đơn chờ "${h.label}"?`} description="Giỏ món sẽ bị xóa." okText="Bỏ" okButtonProps={{ danger: true }}
              onConfirm={() => dropHeld(h.id)}>
              <button className="a-held-close" aria-label={`Bỏ đơn chờ ${h.label}`}><CloseOutlined /></button>
            </Popconfirm>
          </div>
        )
      })}
    </div>
  )
}
