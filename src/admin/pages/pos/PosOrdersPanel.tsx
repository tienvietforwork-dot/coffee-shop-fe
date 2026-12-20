import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Badge, Empty, Segmented, Tag } from 'antd'
import { Link } from 'react-router-dom'
import dayjs from 'dayjs'
import { coreApi } from '@/api/core'
import type { Order, OrderStatus } from '@/api/types'
import { ORDER_CHANNEL, ORDER_STATUS, ORDER_TYPE, money, time } from '@/lib/format'
import { orderNo } from '@/lib/orderInfo'
import { OrderActions } from '../../components/OrderActions'
import { OrderDetailDrawer } from '../../components/OrderDetailDrawer'

/** Điều phối rút gọn cạnh sơ đồ bàn: đơn hôm nay chưa xong, số to theo ngày, thao tác nhanh từng bước. */
const STEPS: { key: OrderStatus; short: string }[] = [
  { key: 'PENDING', short: 'Chờ nhận' },
  { key: 'CONFIRMED', short: 'Chờ pha' },
  { key: 'PREPARING', short: 'Đang pha' },
  { key: 'READY', short: 'Xong' },
]
type Filter = 'ALL' | OrderStatus

export function PosOrdersPanel() {
  const qc = useQueryClient()
  const [filter, setFilter] = useState<Filter>('ALL')
  const [openId, setOpenId] = useState<number | null>(null)
  const today = dayjs().format('YYYY-MM-DD')
  const { data: orders = [] } = useQuery({
    queryKey: ['orders', { from: today, to: today }],
    queryFn: () => coreApi.orders({ from: today, to: today }),
    refetchInterval: 30000,
  })
  const active = useMemo(() => orders
    .filter((o) => STEPS.some((s) => s.key === o.status))
    .sort((a, b) => (a.brewStartAt ?? a.orderedAt).localeCompare(b.brewStartAt ?? b.orderedAt)), [orders])
  const count = (k: OrderStatus) => active.filter((o) => o.status === k).length
  const shown = filter === 'ALL' ? active : active.filter((o) => o.status === filter)
  const done = () => qc.invalidateQueries({ queryKey: ['orders'] })

  return (
    <aside className="a-pos-panel">
      <div className="a-pos-panel-head">
        <b>Đơn đang chạy</b>
        <Badge count={active.length} showZero color="#8c6a52" />
        <Link to="/admin/orders" className="a-pos-panel-link">Điều phối đầy đủ →</Link>
      </div>
      <Segmented size="small" block value={filter} onChange={(v) => setFilter(v as Filter)}
        options={[{ value: 'ALL', label: 'Tất cả' }, ...STEPS.map((s) => ({ value: s.key, label: `${s.short} ${count(s.key) || ''}`.trim() }))]} />
      <div className="a-pos-panel-body">
        {shown.length === 0 && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có đơn" />}
        {shown.map((o) => <MiniTicket key={o.id} o={o} onOpen={() => setOpenId(o.id)} onDone={done} />)}
      </div>
      <OrderDetailDrawer orderId={openId} onClose={() => setOpenId(null)} />
    </aside>
  )
}

function MiniTicket({ o, onOpen, onDone }: { o: Order; onOpen: () => void; onDone: () => void }) {
  const cups = o.items.reduce((n, i) => n + i.quantity, 0)
  return (
    <div className={`a-mini ${o.status === 'PENDING' ? 'is-new' : ''}`} onClick={onOpen}>
      <div className="a-mini-head">
        <span className="a-prio a-prio-sm" title={o.orderCode}>{orderNo(o)}</span>
        <div className="a-mini-info">
          <div>
            <Tag color={ORDER_STATUS[o.status].color} bordered={false}>{ORDER_STATUS[o.status].text}</Tag>
            <span className="a-muted">{o.tableNo ? `Bàn ${o.tableNo}` : ORDER_TYPE[o.orderType]} · {ORDER_CHANNEL[o.channel].text}</span>
          </div>
          <div className="a-mini-items" title={o.items.map((i) => `${i.quantity}× ${i.coffeeName}`).join(', ')}>
            {o.items.map((i) => `${i.quantity}× ${i.coffeeName}`).join(', ')}
          </div>
        </div>
        <div className="a-mini-side">
          <span>{time(o.pickupTime ?? o.orderedAt)}</span>
          <span className="a-muted">{cups} ly · {money(o.totalAmount)}</span>
        </div>
      </div>
      <OrderActions order={o} onDone={onDone} compact />
    </div>
  )
}
