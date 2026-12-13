import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AutoComplete, Button, Card, Col, DatePicker, Form, Input, InputNumber, Modal, Popconfirm, Row, Segmented, Select, Space, Statistic, Tag, Tooltip } from 'antd'
import { PlusOutlined, PrinterOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons'
import dayjs, { type Dayjs } from 'dayjs'
import { QRCodeSVG } from 'qrcode.react'
import { coreApi, type TablePayload } from '@/api/core'
import type { DiningTable, TableStat } from '@/api/types'
import { TABLE_STATUS, money, options } from '@/lib/format'
import { matches } from '@/lib/search'
import { PageHeader } from '../components/PageHeader'
import { StatusTag } from '../components/StatusTag'
import { useAction } from '../components/useCrud'
import { P, usePerm } from '@/lib/perm'

const tableUrl = (qr: string) => `${window.location.origin}/t/${qr}`
const distinct = (vs: (string | undefined)[]) => [...new Set(vs.filter((v): v is string => !!v))].map((value) => ({ value }))
const NO_FLOOR = 'Chưa xếp tầng'
const NO_AREA = 'Chưa xếp khu vực'

type Period = 'today' | '7d' | '30d' | 'custom'
const PERIODS: { value: Period; label: string; days: number }[] = [
  { value: 'today', label: 'Hôm nay', days: 0 }, { value: '7d', label: '7 ngày', days: 6 }, { value: '30d', label: '30 ngày', days: 29 },
]

/** tổng hợp lượt khách của một nhóm bàn; thời gian ngồi trung bình tính theo số lượt có giờ kết thúc */
function summarize(stats: (TableStat | undefined)[]) {
  let sessions = 0, timed = 0, minutes = 0, revenue = 0
  for (const s of stats) {
    if (!s) continue
    sessions += s.sessions
    revenue += s.revenue
    if (s.avgMinutes != null) { timed += s.timedSessions; minutes += s.avgMinutes * s.timedSessions }
  }
  return { sessions, revenue, avgMinutes: timed ? Math.round(minutes / timed) : null, avgRevenue: sessions ? Math.round(revenue / sessions) : 0 }
}
const mins = (m?: number | null) => (m == null ? '—' : m >= 60 ? `${Math.floor(m / 60)}g${String(m % 60).padStart(2, '0')}` : `${m} phút`)

export function TablesPage() {
  const isAdmin = usePerm().can(P.TABLES_EDIT)
  const { data = [] } = useQuery({ queryKey: ['tables'], queryFn: coreApi.tables, refetchInterval: 30000 })
  const [period, setPeriod] = useState<Period>('7d')
  const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs().subtract(6, 'day'), dayjs()])
  const params = { from: range[0].format('YYYY-MM-DD'), to: range[1].format('YYYY-MM-DD') }
  const { data: stats } = useQuery({ queryKey: ['table-stats', params], queryFn: () => coreApi.tableStats(params) })
  const statOf = useMemo(() => new Map((stats?.tables ?? []).map((s) => [s.tableId, s])), [stats])

  const [edit, setEdit] = useState<Partial<DiningTable> | null>(null)
  const [print, setPrint] = useState<DiningTable | null>(null)
  const save = useAction((v: TablePayload & { id?: number }) => (v.id ? coreApi.updateTable(v.id, v) : coreApi.createTable(v)), [['tables']])
  const regen = useAction(coreApi.regenerateQr, [['tables']], 'Đã tạo mã QR mới')
  const del = useAction(coreApi.deleteTable, [['tables']], 'Đã xóa')
  const [keyword, setKeyword] = useState('')
  const [status, setStatus] = useState<DiningTable['status']>()
  const [busyOnly, setBusyOnly] = useState(false)
  const rows = data.filter((t) => (!status || t.status === status) && (!busyOnly || !!t.openOrders)
    && matches(keyword, t.tableNo, t.floor, t.area))

  // tầng → khu vực → bàn, giữ thứ tự xuất hiện (bàn đã xếp theo số bàn)
  const groups = useMemo(() => {
    const floors = new Map<string, Map<string, DiningTable[]>>()
    for (const t of rows) {
      const f = t.floor || NO_FLOOR
      const a = t.area || NO_AREA
      if (!floors.has(f)) floors.set(f, new Map())
      const areas = floors.get(f)!
      if (!areas.has(a)) areas.set(a, [])
      areas.get(a)!.push(t)
    }
    return [...floors.entries()].map(([floor, areas]) => ({ floor, areas: [...areas.entries()].map(([area, tables]) => ({ area, tables })) }))
  }, [rows])

  const all = summarize(data.map((t) => statOf.get(t.id)))
  const busy = data.filter((t) => !!t.openOrders).length
  const top = [...(stats?.tables ?? [])].sort((a, b) => b.sessions - a.sessions)[0]

  const pickPeriod = (p: Period) => {
    setPeriod(p)
    const d = PERIODS.find((x) => x.value === p)
    if (d) setRange([dayjs().subtract(d.days, 'day'), dayjs()])
  }
  const groupLine = (tables: DiningTable[]) => {
    const s = summarize(tables.map((t) => statOf.get(t.id)))
    const open = tables.filter((t) => !!t.openOrders).length
    return (
      <Space size={6} wrap className="small">
        <Tag>{tables.length} bàn{open ? ` · ${open} có khách` : ''}</Tag>
        <Tag color="blue">{s.sessions} lượt</Tag>
        <Tag color="purple">TB {mins(s.avgMinutes)}/lượt</Tag>
        <Tag color="green">{money(s.revenue)}{s.sessions ? ` · ${money(s.avgRevenue)}/lượt` : ''}</Tag>
      </Space>
    )
  }

  return (
    <>
      <PageHeader title="Bàn & mã QR" subtitle="Khách quét QR trên bàn để mở thực đơn và đặt món tại bàn"
        extra={isAdmin && <Button type="primary" icon={<PlusOutlined />} onClick={() => setEdit({ status: 'AVAILABLE', capacity: 4 })}>Thêm bàn</Button>} />
      <Space wrap style={{ marginBottom: 12 }}>
        <Segmented<Period> value={period} onChange={pickPeriod}
          options={[...PERIODS.map(({ value, label }) => ({ value, label })), { value: 'custom', label: 'Tùy chọn' }]} />
        {period === 'custom' && <DatePicker.RangePicker value={range} onChange={(v) => v && setRange([v[0]!, v[1]!])} format="DD/MM/YYYY" allowClear={false} />}
      </Space>
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={12} md={6}><Card size="small"><Statistic title="Bàn đang có khách" value={busy} suffix={<span className="a-muted small">/ {data.length}</span>} /></Card></Col>
        <Col xs={12} md={6}><Card size="small"><Statistic title="Lượt khách" value={all.sessions}
          suffix={top?.sessions ? <span className="a-muted small">· nhiều nhất bàn {top.tableNo} ({top.sessions})</span> : undefined} /></Card></Col>
        <Col xs={12} md={6}><Card size="small"><Tooltip title="Từ lúc gọi món đầu tiên đến khi phục vụ xong / thanh toán">
          <Statistic title="Thời gian ngồi TB / lượt" value={mins(all.avgMinutes)} /></Tooltip></Card></Col>
        <Col xs={12} md={6}><Card size="small"><Statistic title="Doanh thu TB / lượt" value={all.avgRevenue} formatter={(v) => money(Number(v))}
          suffix={<span className="a-muted small">· tổng {money(all.revenue)}</span>} valueStyle={{ color: '#389e0d' }} /></Card></Col>
      </Row>
      <Space wrap style={{ marginBottom: 12 }}>
        <Input allowClear prefix={<SearchOutlined />} placeholder="Số bàn, tầng, khu vực" style={{ width: 240 }}
          value={keyword} onChange={(e) => setKeyword(e.target.value)} />
        <Select allowClear placeholder="Trạng thái" style={{ width: 160 }} value={status} onChange={setStatus} options={options(TABLE_STATUS)} />
        <Select style={{ width: 170 }} value={busyOnly} onChange={setBusyOnly}
          options={[{ value: false, label: 'Mọi bàn' }, { value: true, label: 'Đang có đơn mở' }]} />
      </Space>

      {groups.map(({ floor, areas }) => (
        <Card key={floor} size="small" style={{ marginBottom: 16 }}
          title={<Space wrap><b style={{ fontSize: 16 }}>{floor}</b>{groupLine(areas.flatMap((a) => a.tables))}</Space>}>
          {areas.map(({ area, tables }) => (
            <div key={area} style={{ marginBottom: 12 }}>
              {areas.length > 1 || area !== NO_AREA ? (
                <Space wrap style={{ margin: '4px 0 10px' }}><b>{area}</b>{areas.length > 1 && groupLine(tables)}</Space>
              ) : null}
              <Row gutter={[16, 16]}>
                {tables.map((t) => {
                  const s = statOf.get(t.id)
                  return (
                    <Col key={t.id} xs={12} md={8} xl={6}>
                      <Card className="a-table-card"
                        actions={[
                          <PrinterOutlined key="p" onClick={() => setPrint(t)} />,
                          ...(isAdmin ? [
                            <span key="e" onClick={() => setEdit(t)}>Sửa</span>,
                            <Popconfirm key="r" title="Tạo QR mới? Mã cũ sẽ không dùng được nữa." onConfirm={() => regen.mutate(t.id)}><ReloadOutlined /></Popconfirm>,
                          ] : []),
                        ]}>
                        <div className="a-table-no">{t.tableNo}</div>
                        <QRCodeSVG value={tableUrl(t.qrCode)} size={96} />
                        <div className="a-muted">{t.capacity ? `${t.capacity} chỗ` : ''}</div>
                        <StatusTag label={TABLE_STATUS[t.status]} />
                        <div style={{ marginTop: 6 }}>
                          {!!t.openOrders && <Tag color="orange">{t.openOrders} đơn mở · {money(t.openAmount ?? 0)}</Tag>}
                          <div className="small" style={{ marginTop: 4 }}>
                            <b>{s?.sessions ?? 0}</b> lượt · TB <b>{mins(s?.avgMinutes)}</b>
                          </div>
                          <div className="a-muted small">
                            {s?.sessions ? `${money(s.avgRevenue)}/lượt` : 'Chưa có lượt'}
                            {s?.busiestHour != null && ` · đông lúc ${s.busiestHour}h`}
                          </div>
                        </div>
                      </Card>
                    </Col>
                  )
                })}
              </Row>
            </div>
          ))}
        </Card>
      ))}

      <Modal open={!!edit} title={edit?.id ? `Sửa bàn ${edit.tableNo}` : 'Thêm bàn'} footer={null} onCancel={() => setEdit(null)} destroyOnHidden>
        <Form layout="vertical" initialValues={edit ?? {}} onFinish={(v) => save.mutate({ ...v, id: edit?.id }, { onSuccess: () => setEdit(null) })}>
          <div className="a-grid-2">
            <Form.Item name="tableNo" label="Số bàn" rules={[{ required: true }]}><Input maxLength={10} /></Form.Item>
            <Form.Item name="capacity" label="Sức chứa"><InputNumber min={1} style={{ width: '100%' }} /></Form.Item>
          </div>
          <div className="a-grid-2">
            <Form.Item name="floor" label="Tầng" extra="Màn bàn và sơ đồ bàn ở màn order nhóm theo tầng">
              <AutoComplete options={distinct(data.map((t) => t.floor))} placeholder="Tầng trệt, Lầu 1…" maxLength={50} />
            </Form.Item>
            <Form.Item name="area" label="Khu vực">
              <AutoComplete options={distinct(data.map((t) => t.area))} placeholder="Trong nhà, Sân vườn…" maxLength={50} />
            </Form.Item>
          </div>
          <Form.Item name="status" label="Trạng thái"><Select options={options(TABLE_STATUS)} /></Form.Item>
          <Space style={{ width: '100%', justifyContent: 'space-between' }}>
            {edit?.id ? <Popconfirm title="Xóa bàn?" onConfirm={() => del.mutate(edit.id!, { onSuccess: () => setEdit(null) })}><Button danger>Xóa</Button></Popconfirm> : <span />}
            <Button type="primary" htmlType="submit" loading={save.isPending}>Lưu</Button>
          </Space>
        </Form>
      </Modal>
      <Modal open={!!print} footer={<Button type="primary" icon={<PrinterOutlined />} onClick={() => window.print()}>In</Button>} onCancel={() => setPrint(null)} width={380}>
        {print && (
          <div className="a-qr-print">
            <div className="a-qr-brand">☕ Coffeeholic</div>
            <QRCodeSVG value={tableUrl(print.qrCode)} size={240} />
            <div className="a-qr-table">Bàn {print.tableNo}</div>
            <p>Quét mã để xem thực đơn & gọi món</p>
            <small>{tableUrl(print.qrCode)}</small>
          </div>
        )}
      </Modal>
    </>
  )
}
