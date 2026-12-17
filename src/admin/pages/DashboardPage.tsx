import { Alert, Card, Col, Empty, List, Progress, Row, Space, Statistic, Tag, Tooltip } from 'antd'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import {
  ArrowDownOutlined, ArrowUpOutlined, CarOutlined, ClockCircleOutlined, DollarOutlined, FireOutlined, ShoppingCartOutlined,
  TableOutlined, TeamOutlined, WarningOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import type { ReactNode } from 'react'
import { coreApi } from '@/api/core'
import { ORDER_CHANNEL, ORDER_STATUS, money, time } from '@/lib/format'
import { PageHeader } from '../components/PageHeader'
import { StatusTag } from '../components/StatusTag'

/** so với hôm qua: tăng xanh / giảm đỏ ({@code inverse}: giảm là tốt, vd đơn hủy) */
function Trend({ now, before, inverse }: { now: number; before: number; inverse?: boolean }) {
  if (!before) return now ? <span className="a-muted small">hôm qua: 0</span> : <span className="a-muted small">&nbsp;</span>
  const pct = Math.round(((now - before) / before) * 100)
  if (pct === 0) return <span className="a-muted small">= hôm qua</span>
  const good = inverse ? pct < 0 : pct > 0
  return (
    <span className="small" style={{ color: good ? '#389e0d' : '#cf1322' }}>
      {pct > 0 ? <ArrowUpOutlined /> : <ArrowDownOutlined />} {Math.abs(pct)}% so với hôm qua
    </span>
  )
}

function KpiCard({ title, icon, now, before, format, inverse, link }: {
  title: string; icon: ReactNode; now: number; before: number; format?: (v: number) => string; inverse?: boolean; link?: string
}) {
  const body = (
    <Card size="small">
      <Statistic title={title} value={now} prefix={icon} formatter={format ? (v) => format(Number(v)) : undefined} />
      <Trend now={now} before={before} inverse={inverse} />
    </Card>
  )
  return link ? <Link to={link}>{body}</Link> : body
}

/** 45 phút · 3 giờ 10 phút · 2 ngày */
const waited = (m: number) => (m < 60 ? `${m} phút` : m < 1440 ? `${Math.floor(m / 60)} giờ${m % 60 ? ` ${m % 60} phút` : ''}` : `${Math.floor(m / 1440)} ngày`)

const ACTIVE_COLS =['PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'DELIVERING'] as const

/**
 * Tổng quan vận hành (trang chủ quản trị): hôm nay so với hôm qua, đơn theo giờ / kênh / trạng thái, đơn chờ lâu, bàn,
 * giao hàng, ca thu ngân, nhân viên trong ca, cảnh báo cần xử lý. Cập nhật realtime khi có đơn mới / đổi trạng thái.
 */
export function DashboardPage() {
  const { data: response } = useQuery({ queryKey: ['dashboard'], queryFn: coreApi.dashboard, refetchInterval: 60000 })
  if (!response) return <PageHeader title="Tổng quan vận hành" subtitle={dayjs().format('dddd, DD/MM/YYYY')} />
  // Support older app-core dashboard DTOs as well as the expanded dashboard contract.
  // This prevents an absent `hours` field from crashing the entire admin route after login.
  const data = {
    ...response,
    today: response.today ?? {
      orders: response.todayOrders ?? 0, completed: 0, cancelled: 0,
      revenue: response.todayRevenue ?? 0, avgOrderValue: 0,
    },
    yesterday: response.yesterday ?? { orders: 0, completed: 0, cancelled: 0, revenue: 0, avgOrderValue: 0 },
    channels: response.channels ?? [],
    activeByStatus: response.activeByStatus ?? {},
    hours: response.hours ?? [],
    lateOrders: response.lateOrders ?? [],
    tables: response.tables ?? { total: 0, occupied: 0 },
    delivery: response.delivery ?? { waiting: 0, delivering: response.activeOrders ?? 0, deliveredToday: 0 },
    cashShift: response.cashShift ?? null,
    staffing: response.staffing ?? { scheduled: 0, working: 0, late: 0, absent: 0, workingNames: [] },
    alerts: response.alerts ?? { soldOutCoffees: [], openIncidents: 0, refundPending: 0, failedNotifications: 0, failedInvoices: 0 },
    topCoffeesToday: response.topCoffeesToday ?? [],
    topCoffeesThisWeek: response.topCoffeesThisWeek ?? [],
    generatedAt: response.generatedAt ?? new Date().toISOString(),
  }
  const t = data.today
  const y = data.yesterday
  const maxHour = Math.max(1, ...data.hours.flatMap((h) => [h.today, h.yesterday]))
  const totalActive = ACTIVE_COLS.reduce((s, k) => s + (data.activeByStatus[k] ?? 0), 0)
  const a = data.alerts
  const alerts = [
    a.soldOutCoffees.length > 0 && { text: `${a.soldOutCoffees.length} món hết: ${a.soldOutCoffees.join(', ')}`, link: '/admin/coffees' },
    a.openIncidents > 0 && { text: `${a.openIncidents} sự cố chưa xử lý`, link: '/admin/incidents' },
    a.refundPending > 0 && { text: `${a.refundPending} khoản chờ hoàn tiền thủ công`, link: '/admin/payment-reconciliation' },
    a.failedNotifications > 0 && { text: `${a.failedNotifications} tin nhắn gửi khách lỗi hôm nay`, link: '/admin/notifications' },
    a.failedInvoices > 0 && { text: `${a.failedInvoices} hóa đơn điện tử phát hành lỗi`, link: '/admin/invoices' },
    a.expiredBatches > 0 && { text: `${a.expiredBatches} lô nguyên liệu đã quá hạn`, link: '/admin/materials' },
    a.expiringBatches > 0 && { text: `${a.expiringBatches} lô nguyên liệu sắp hết hạn`, link: '/admin/materials' },
    data.lateOrders.length > 0 && { text: `${data.lateOrders.length} đơn chờ quá 15 phút`, link: '/admin/orders' },
  ].filter(Boolean) as { text: string; link: string }[]

  return (
    <>
      <PageHeader title="Tổng quan vận hành" subtitle={`${dayjs().format('dddd, DD/MM/YYYY')} · cập nhật ${time(data.generatedAt)}`} />

      {alerts.length > 0 && (
        <Alert type="warning" showIcon icon={<WarningOutlined />} style={{ marginBottom: 16 }} message="Cần xử lý"
          description={<Space size={[16, 4]} wrap>{alerts.map((x) => <Link key={x.text} to={x.link}>• {x.text}</Link>)}</Space>} />
      )}

      <Row gutter={[16, 16]}>
        <Col xs={12} lg={6}><KpiCard title="Đơn hôm nay" icon={<ShoppingCartOutlined />} now={t.orders} before={y.orders} link="/admin/orders" /></Col>
        <Col xs={12} lg={6}><KpiCard title="Doanh thu" icon={<DollarOutlined />} now={t.revenue} before={y.revenue} format={money} /></Col>
        <Col xs={12} lg={6}><KpiCard title="Giá trị TB / đơn" icon={<DollarOutlined />} now={t.avgOrderValue} before={y.avgOrderValue} format={money} /></Col>
        <Col xs={12} lg={6}><KpiCard title="Đơn hủy / từ chối" icon={<WarningOutlined />} now={t.cancelled} before={y.cancelled} inverse /></Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} lg={16}>
          <Card size="small" title="Đơn theo giờ"
            extra={<Space size={12} className="small"><span><Tag color="#c8873a">&nbsp;</Tag>Hôm nay</span><span><Tag color="#e9dccb">&nbsp;</Tag>Hôm qua</span></Space>}>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 170 }}>
              {data.hours.map((h) => (
                <Tooltip key={h.hour} title={`${h.hour}h: hôm nay ${h.today} đơn · hôm qua ${h.yesterday} đơn`}>
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: 140, width: '100%' }}>
                      <div style={{ flex: 1, height: Math.round((h.yesterday / maxHour) * 140), background: '#e9dccb', borderRadius: 3 }} />
                      <div style={{ flex: 1, height: Math.round((h.today / maxHour) * 140), background: '#c8873a', borderRadius: 3 }} />
                    </div>
                    <span className="a-muted" style={{ fontSize: 10 }}>{h.hour}</span>
                  </div>
                </Tooltip>
              ))}
            </div>
          </Card>
        </Col>
        <Col xs={24} lg={8}>
          <Card size="small" title="Theo kênh hôm nay">
            {!data.channels.length ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có đơn" /> : data.channels.map((c) => (
              <div key={c.channel} style={{ marginBottom: 10 }}>
                <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                  <StatusTag label={ORDER_CHANNEL[c.channel]} />
                  <span className="small"><b>{c.orders}</b> đơn · {money(c.revenue)}</span>
                </Space>
                <Progress percent={t.orders ? Math.round((c.orders / t.orders) * 100) : 0} size="small" strokeColor="#c8873a" />
              </div>
            ))}
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} lg={8}>
          <Card size="small" title={<><FireOutlined /> Đơn đang xử lý ({totalActive})</>} extra={<Link to="/admin/orders">Điều phối</Link>}>
            {ACTIVE_COLS.map((k) => (
              <Space key={k} style={{ width: '100%', justifyContent: 'space-between', marginBottom: 6 }}>
                <StatusTag label={ORDER_STATUS[k]} /><b>{data.activeByStatus[k] ?? 0}</b>
              </Space>
            ))}
          </Card>
        </Col>
        <Col xs={24} lg={16}>
          <Card size="small" title={<><ClockCircleOutlined /> Đơn chờ lâu (chưa pha xong &gt; 15 phút)</>}>
            <List size="small" dataSource={data.lateOrders} locale={{ emptyText: 'Không có đơn chờ lâu' }}
              renderItem={(o) => (
                <List.Item extra={<Tag color={o.waitingMinutes >= 30 ? 'red' : 'orange'}>{waited(o.waitingMinutes)}</Tag>}>
                  <Space wrap><b>{o.orderCode}</b><StatusTag label={ORDER_STATUS[o.status]} /><StatusTag label={ORDER_CHANNEL[o.channel]} />{o.tableNo && <Tag>Bàn {o.tableNo}</Tag>}</Space>
                </List.Item>
              )} />
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={12} lg={6}>
          <Link to="/admin/tables"><Card size="small">
            <Statistic title="Bàn đang có khách" prefix={<TableOutlined />} value={data.tables.occupied} suffix={<span className="a-muted small">/ {data.tables.total}</span>} />
            <Progress percent={data.tables.total ? Math.round((data.tables.occupied / data.tables.total) * 100) : 0} size="small" strokeColor="#c8873a" />
          </Card></Link>
        </Col>
        <Col xs={12} lg={6}>
          <Link to="/admin/shipments"><Card size="small">
            <Statistic title="Giao hàng" prefix={<CarOutlined />} value={data.delivery.delivering} suffix={<span className="a-muted small">đang giao</span>} />
            <div className="a-muted small">{data.delivery.waiting} chờ giao · {data.delivery.deliveredToday} đã giao hôm nay</div>
          </Card></Link>
        </Col>
        <Col xs={12} lg={6}>
          <Link to="/admin/cash-shifts"><Card size="small">
            {data.cashShift ? <>
              <Statistic title={`Ca ${data.cashShift.code} · ${data.cashShift.staffName ?? ''}`} prefix={<DollarOutlined />} value={data.cashShift.expectedCash} formatter={(v) => money(Number(v))} />
              <div className="a-muted small">Tiền mặt trong két (lý thuyết) · mở lúc {time(data.cashShift.openedAt)}</div>
            </> : <Statistic title="Ca thu ngân" value="Chưa mở ca" valueStyle={{ color: '#cf1322', fontSize: 20 }} />}
          </Card></Link>
        </Col>
        <Col xs={12} lg={6}>
          <Link to="/admin/work-shifts"><Card size="small">
            <Statistic title="Nhân viên đang trong ca" prefix={<TeamOutlined />} value={data.staffing.working} suffix={<span className="a-muted small">/ {data.staffing.scheduled} xếp ca</span>} />
            <div className="a-muted small">
              {data.staffing.late > 0 && <span style={{ color: '#d46b08' }}>{data.staffing.late} đi muộn · </span>}
              {data.staffing.absent > 0 && <span style={{ color: '#cf1322' }}>{data.staffing.absent} vắng · </span>}
              {data.staffing.workingNames.slice(0, 3).join(', ')}{data.staffing.workingNames.length > 3 ? '…' : ''}
            </div>
          </Card></Link>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} lg={12}>
          <Card size="small" title="Bán chạy hôm nay">
            <List size="small" dataSource={data.topCoffeesToday} locale={{ emptyText: 'Chưa có dữ liệu' }}
              renderItem={(c, i) => <List.Item extra={<b>{c.quantity} ly</b>}><span><Tag color={i === 0 ? 'gold' : 'default'}>#{i + 1}</Tag>{c.name}</span></List.Item>} />
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card size="small" title="Bán chạy 7 ngày">
            <List size="small" dataSource={data.topCoffeesThisWeek} locale={{ emptyText: 'Chưa có dữ liệu' }}
              renderItem={(c, i) => <List.Item extra={<b>{c.quantity} ly</b>}><span><Tag color={i === 0 ? 'gold' : 'default'}>#{i + 1}</Tag>{c.name}</span></List.Item>} />
          </Card>
        </Col>
      </Row>
    </>
  )
}
