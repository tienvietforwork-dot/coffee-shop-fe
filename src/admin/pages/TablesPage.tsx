import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button, Card, Col, DatePicker, Form, Input, InputNumber, Modal, Popconfirm, Row, Segmented, Select, Space, Statistic, Tag, Tooltip } from 'antd'
import { DeleteOutlined, EditOutlined, PlusOutlined, PrinterOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons'
import dayjs, { type Dayjs } from 'dayjs'
import { QRCodeSVG } from 'qrcode.react'
import { coreApi, type TablePayload } from '@/api/core'
import type { DiningTable, TableArea, TableFloor, TableStat } from '@/api/types'
import { TABLE_STATUS, money, options } from '@/lib/format'
import { matches } from '@/lib/search'
import { PageHeader } from '../components/PageHeader'
import { StatusTag } from '../components/StatusTag'
import { useAction } from '../components/useCrud'
import { P, usePerm } from '@/lib/perm'

const tableUrl = (qr: string) => `${window.location.origin}/t/${qr}`
const NO_FLOOR = 'Chưa xếp tầng'
const NO_AREA = 'Chưa xếp khu vực'

/** đang thêm / sửa tầng hoặc khu vực (khu vực luôn thuộc một tầng) */
type LayoutEdit = { kind: 'floor' | 'area'; id?: number; floorId?: number; name?: string; sortOrder?: number }

/** form bàn: chọn tầng rồi khu vực của tầng đó; chọn khu vực trước thì tầng tự theo khu vực */
function TableLocationFields({ floors }: { floors: TableFloor[] }) {
  const form = Form.useFormInstance()
  const floorId: number | undefined = Form.useWatch('floorId', form)
  const areas = floorId ? floors.find((f) => f.id === floorId)?.areas ?? [] : floors.flatMap((f) => f.areas)
  const floorName = (id: number) => floors.find((f) => f.id === id)?.name
  return (
    <div className="a-grid-2">
      <Form.Item name="floorId" label="Tầng" extra="Màn bàn và sơ đồ bàn ở màn order nhóm theo tầng">
        <Select allowClear placeholder={NO_FLOOR} options={floors.map((f) => ({ value: f.id, label: f.name }))}
          onChange={(v) => {
            const area = form.getFieldValue('areaId')
            if (area && !floors.find((f) => f.id === v)?.areas.some((a) => a.id === area)) form.setFieldValue('areaId', undefined)
          }} />
      </Form.Item>
      <Form.Item name="areaId" label="Khu vực">
        <Select allowClear placeholder={NO_AREA}
          options={areas.map((a) => ({ value: a.id, label: floorId ? a.name : `${a.name} · ${floorName(a.floorId)}` }))}
          onChange={(v) => { const a = areas.find((x) => x.id === v); if (a) form.setFieldValue('floorId', a.floorId) }} />
      </Form.Item>
    </div>
  )
}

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
  const save = useAction((v: TablePayload & { id?: number }) =>
    (v.id ? coreApi.updateTable(v.id, v) : coreApi.createTable(v)), [['tables'], ['table-floors']])
  const regen = useAction(coreApi.regenerateQr, [['tables']], 'Đã tạo mã QR mới')
  const del = useAction(coreApi.deleteTable, [['tables'], ['table-floors']], 'Đã xóa')
  const { data: floors = [] } = useQuery({ queryKey: ['table-floors'], queryFn: coreApi.tableFloors })
  const layoutKeys = [['tables'], ['table-floors']]
  const [layout, setLayout] = useState<LayoutEdit | null>(null)
  const saveLayout = useAction((v: LayoutEdit & { name: string; sortOrder?: number }): Promise<unknown> => {
    if (v.kind === 'floor') return v.id ? coreApi.updateFloor(v.id, v) : coreApi.createFloor(v)
    return v.id ? coreApi.updateArea(v.id, { ...v, floorId: v.floorId! }) : coreApi.createArea({ ...v, floorId: v.floorId! })
  }, layoutKeys)
  const delFloor = useAction(coreApi.deleteFloor, layoutKeys, 'Đã xóa tầng')
  const delArea = useAction(coreApi.deleteArea, layoutKeys, 'Đã xóa khu vực')
  const [keyword, setKeyword] = useState('')
  const [status, setStatus] = useState<DiningTable['status']>()
  const [busyOnly, setBusyOnly] = useState(false)
  const rows = data.filter((t) => (!status || t.status === status) && (!busyOnly || !!t.openOrders)
    && matches(keyword, t.tableNo, t.floor, t.area))

  // tầng → khu vực → bàn theo thứ tự tầng / khu vực đã đặt; tầng / khu vực trống vẫn hiện khi không lọc,
  // bàn chưa xếp tầng / khu vực đứng cuối
  const filtering = !!keyword || !!status || busyOnly
  const groups = useMemo(() => {
    const out: { floor?: TableFloor; name: string; areas: { area?: TableArea; name: string; tables: DiningTable[] }[] }[] = []
    const byFloor = (id?: number | null) => rows.filter((t) => (t.floorId ?? null) === (id ?? null))
    type AreaGroup = { area?: TableArea; name: string; tables: DiningTable[] }
    const split = (tables: DiningTable[], areas: TableArea[]): AreaGroup[] => [
      ...areas.map((a) => ({ area: a, name: a.name, tables: tables.filter((t) => t.areaId === a.id) })),
      { name: NO_AREA, tables: tables.filter((t) => !t.areaId) } as AreaGroup,
    ].filter((g) => g.tables.length || (!filtering && g.area))
    for (const f of floors) {
      const areas = split(byFloor(f.id), f.areas)
      if (areas.length || !filtering) out.push({ floor: f, name: f.name, areas })
    }
    const loose = byFloor(null)
    if (loose.length) out.push({ name: NO_FLOOR, areas: [{ name: NO_AREA, tables: loose }] })
    return out
  }, [rows, floors, filtering])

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
        extra={isAdmin && (
          <Space>
            <Button icon={<PlusOutlined />} onClick={() => setLayout({ kind: 'floor' })}>Thêm tầng</Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setEdit({ status: 'AVAILABLE', capacity: 4 })}>Thêm bàn</Button>
          </Space>
        )} />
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

      {groups.map(({ floor, name, areas }) => (
        <Card key={floor?.id ?? 'none'} size="small" style={{ marginBottom: 16 }}
          title={<Space wrap><b style={{ fontSize: 16 }}>{name}</b>{groupLine(areas.flatMap((a) => a.tables))}</Space>}
          extra={isAdmin && floor && (
            <Space size={4}>
              <Button size="small" type="text" icon={<PlusOutlined />} onClick={() => setEdit({ status: 'AVAILABLE', capacity: 4, floorId: floor.id })}>Bàn</Button>
              <Button size="small" type="text" icon={<PlusOutlined />} onClick={() => setLayout({ kind: 'area', floorId: floor.id })}>Khu vực</Button>
              <Button size="small" type="text" icon={<EditOutlined />} onClick={() => setLayout({ kind: 'floor', ...floor })} />
              <Popconfirm title={`Xóa tầng ${floor.name}?`}
                description={floor.tables ? `${floor.tables} bàn vẫn giữ nguyên, chuyển về "${NO_FLOOR}".` : 'Khu vực của tầng cũng bị xóa.'}
                onConfirm={() => delFloor.mutate(floor.id)}>
                <Button size="small" type="text" danger icon={<DeleteOutlined />} />
              </Popconfirm>
            </Space>
          )}>
          {!areas.length && <div className="a-muted">Tầng chưa có bàn nào</div>}
          {areas.map(({ area, name: areaName, tables }) => (
            <div key={area?.id ?? 'none'} style={{ marginBottom: 12 }}>
              {areas.length > 1 || area ? (
                <Space wrap style={{ margin: '4px 0 10px' }}>
                  <b>{areaName}</b>{areas.length > 1 && groupLine(tables)}
                  {isAdmin && area && (
                    <Space size={0}>
                      <Button size="small" type="text" icon={<PlusOutlined />} title="Thêm bàn vào khu vực"
                        onClick={() => setEdit({ status: 'AVAILABLE', capacity: 4, floorId: area.floorId, areaId: area.id })} />
                      <Button size="small" type="text" icon={<EditOutlined />} onClick={() => setLayout({ kind: 'area', ...area })} />
                      <Popconfirm title={`Xóa khu vực ${area.name}?`}
                        description={area.tables ? `${area.tables} bàn vẫn giữ nguyên, chuyển về "${NO_AREA}".` : undefined}
                        onConfirm={() => delArea.mutate(area.id)}>
                        <Button size="small" type="text" danger icon={<DeleteOutlined />} />
                      </Popconfirm>
                    </Space>
                  )}
                </Space>
              ) : null}
              {!tables.length && <div className="a-muted small">Chưa có bàn</div>}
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
          <TableLocationFields floors={floors} />
          <Form.Item name="status" label="Trạng thái"><Select options={options(TABLE_STATUS)} /></Form.Item>
          <Space style={{ width: '100%', justifyContent: 'space-between' }}>
            {edit?.id ? <Popconfirm title="Xóa bàn?" onConfirm={() => del.mutate(edit.id!, { onSuccess: () => setEdit(null) })}><Button danger>Xóa</Button></Popconfirm> : <span />}
            <Button type="primary" htmlType="submit" loading={save.isPending}>Lưu</Button>
          </Space>
        </Form>
      </Modal>
      <Modal open={!!layout} footer={null} onCancel={() => setLayout(null)} destroyOnHidden
        title={layout?.kind === 'floor' ? (layout.id ? `Sửa tầng ${layout.name}` : 'Thêm tầng') : (layout?.id ? `Sửa khu vực ${layout.name}` : 'Thêm khu vực')}>
        <Form layout="vertical" initialValues={layout ?? {}}
          onFinish={(v) => saveLayout.mutate({ ...layout!, ...v }, { onSuccess: () => setLayout(null) })}>
          {layout?.kind === 'area' && (
            <Form.Item name="floorId" label="Thuộc tầng" rules={[{ required: true }]}
              extra={layout.id ? 'Chuyển sang tầng khác thì các bàn trong khu vực đi theo' : undefined}>
              <Select options={floors.map((f) => ({ value: f.id, label: f.name }))} />
            </Form.Item>
          )}
          <div className="a-grid-2">
            <Form.Item name="name" label={layout?.kind === 'floor' ? 'Tên tầng' : 'Tên khu vực'} rules={[{ required: true, whitespace: true }]}>
              <Input maxLength={50} placeholder={layout?.kind === 'floor' ? 'Tầng trệt, Lầu 1…' : 'Trong nhà, Sân vườn…'} autoFocus />
            </Form.Item>
            <Form.Item name="sortOrder" label="Thứ tự" extra="Nhỏ đứng trước; để trống khi thêm = xếp cuối">
              <InputNumber style={{ width: '100%' }} />
            </Form.Item>
          </div>
          <Space style={{ width: '100%', justifyContent: 'flex-end' }}>
            <Button type="primary" htmlType="submit" loading={saveLayout.isPending}>Lưu</Button>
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
