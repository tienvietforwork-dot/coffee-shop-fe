import { useState } from 'react'
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { App, Button, Card, Col, DatePicker, Input, Modal, Popconfirm, Row, Select, Space, Statistic, Table, Typography, Alert } from 'antd'
import { Line, Pie, Column } from '@ant-design/charts'
import dayjs, { type Dayjs } from 'dayjs'
import { statsApi, type StatsDailySnapshot, type StatsSavedView, type StatsSavedViewRequest, type TopCoffee } from '@/api/stats'
import { errorMessage } from '@/api/client'
import { ORDER_CHANNEL, money } from '@/lib/format'
import type { OrderChannel } from '@/api/types'
import { PageHeader } from '../components/PageHeader'
import { ServiceGate } from '../components/ServiceGate'

const channelOptions = [
  { value: 'COUNTER', label: 'Tại quầy' },
  { value: 'QR', label: 'QR tại bàn' },
  { value: 'ONLINE', label: 'Trực tuyến' },
]
const orderTypeOptions = [
  { value: 'DINE_IN', label: 'Dùng tại quán' },
  { value: 'TAKE_AWAY', label: 'Mang đi' },
  { value: 'DELIVERY', label: 'Giao hàng' },
]
const csvCell = (value: unknown) => {
  let text = value == null ? '' : String(value)
  if (/^[=+@-]/.test(text)) text = `'${text}`
  return `"${text.replaceAll('"', '""')}"`
}

export function StatsPage() {
  const { message } = App.useApp()
  const queryClient = useQueryClient()
  const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs().subtract(29, 'day'), dayjs()])
  const [granularity, setGranularity] = useState<'day' | 'week' | 'month'>('day')
  const [categoryId, setCategoryId] = useState<number>()
  const [topN, setTopN] = useState(20)
  const [search, setSearch] = useState('')
  const [channel, setChannel] = useState<string>()
  const [orderType, setOrderType] = useState<string>()
  const [exporting, setExporting] = useState(false)
  const [savedViewId, setSavedViewId] = useState<number>()
  const [savedViewSearch, setSavedViewSearch] = useState('')
  const [editingViewId, setEditingViewId] = useState<number>()
  const [viewName, setViewName] = useState('')
  const [viewModalOpen, setViewModalOpen] = useState(false)
  const [savingView, setSavingView] = useState(false)
  const [rebuildingSnapshot, setRebuildingSnapshot] = useState(false)
  const from = range[0].format('YYYY-MM-DD')
  const to = range[1].format('YYYY-MM-DD')
  const filters = { channel, orderType }
  const [summary, revenue, top, channels, hours] = useQueries({
    queries: [
      { queryKey: ['stats-summary', from, to, channel, orderType], queryFn: () => statsApi.summary(from, to, filters), retry: false },
      { queryKey: ['stats-revenue', from, to, granularity, channel, orderType], queryFn: () => statsApi.revenue(from, to, granularity, filters), retry: false },
      { queryKey: ['stats-top', from, to, categoryId, channel, orderType], queryFn: () => statsApi.topCoffees(from, to, categoryId, 100, filters), retry: false },
      { queryKey: ['stats-channels', from, to, channel, orderType], queryFn: () => statsApi.channels(from, to, filters), retry: false },
      { queryKey: ['stats-hours', from, to, channel, orderType], queryFn: () => statsApi.hours(from, to, filters), retry: false },
    ],
  })
  const categories = useQuery({ queryKey: ['stats-coffee-categories'], queryFn: statsApi.categories, retry: false })
  const savedViews = useQuery({
    queryKey: ['stats-saved-views', savedViewSearch],
    queryFn: () => statsApi.savedViews(savedViewSearch || undefined),
    retry: false,
  })
  const dailySnapshots = useQuery({
    queryKey: ['stats-daily-snapshots', from, to],
    queryFn: () => statsApi.dailySnapshots(from, to),
    retry: false,
  })
  const allLoading = summary.isLoading || revenue.isLoading || top.isLoading || channels.isLoading || hours.isLoading
  const pageError = summary.error || revenue.error || top.error || channels.error || hours.error
  const filteredTop = (top.data ?? []).filter(item => item.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())).slice(0, topN)

  function applyRecentDays(days: number) {
    setRange([dayjs().subtract(days - 1, 'day'), dayjs()])
  }

  function applySavedView(id?: number) {
    if (!id) {
      setSavedViewId(undefined)
      return
    }
    const view = savedViews.data?.find(item => item.id === id)
    if (!view) return
    setSavedViewId(view.id)
    setRange([dayjs(view.from), dayjs(view.to)])
    setGranularity(view.granularity)
    setChannel(view.channel ?? undefined)
    setOrderType(view.orderType ?? undefined)
    setCategoryId(view.categoryId ?? undefined)
    setTopN(view.topN)
  }

  function openSavedViewModal(view?: StatsSavedView) {
    setEditingViewId(view?.id)
    setViewName(view?.name ?? '')
    setViewModalOpen(true)
  }

  async function saveView() {
    const normalizedName = viewName.trim()
    if (!normalizedName) {
      message.warning('Nhập tên cho báo cáo đã lưu')
      return
    }
    const body: StatsSavedViewRequest = {
      name: normalizedName, from, to, granularity,
      channel: channel ?? null, orderType: orderType ?? null,
      categoryId: categoryId ?? null, topN,
    }
    try {
      setSavingView(true)
      const saved = editingViewId
        ? await statsApi.updateSavedView(editingViewId, body)
        : await statsApi.createSavedView(body)
      setSavedViewSearch('')
      await queryClient.invalidateQueries({ queryKey: ['stats-saved-views'] })
      setSavedViewId(saved.id)
      setViewModalOpen(false)
      message.success(editingViewId ? 'Đã cập nhật báo cáo đã lưu' : 'Đã lưu bộ lọc báo cáo')
    } catch (error) {
      message.error(errorMessage(error))
    } finally {
      setSavingView(false)
    }
  }

  async function deleteSavedView() {
    if (!savedViewId) return
    try {
      await statsApi.deleteSavedView(savedViewId)
      setSavedViewId(undefined)
      await queryClient.invalidateQueries({ queryKey: ['stats-saved-views'] })
      message.success('Đã xóa báo cáo đã lưu')
    } catch (error) {
      message.error(errorMessage(error))
    }
  }

  async function rebuildYesterdaySnapshot() {
    try {
      setRebuildingSnapshot(true)
      const yesterday = dayjs().subtract(1, 'day').format('YYYY-MM-DD')
      await statsApi.rebuildDailySnapshot(yesterday)
      await dailySnapshots.refetch()
      message.success('Đã tạo lại snapshot KPI hôm qua')
    } catch (error) {
      message.error(errorMessage(error))
    } finally {
      setRebuildingSnapshot(false)
    }
  }

  async function exportCsv() {
    try {
      setExporting(true)
      const rows: unknown[][] = [
        ['section', 'date', 'name', 'orders', 'quantity', 'revenue', 'discount', 'average_order_value'],
        ['summary', `${from} - ${to}`, 'Tổng quan', summary.data?.orders, '', summary.data?.revenue, summary.data?.discount, summary.data?.avgOrderValue],
        ...(revenue.data ?? []).map(row => ['revenue', row.date, '', row.orders, '', row.revenue, row.discount, '']),
        ...(filteredTop).map(row => ['top_coffee', '', row.name, '', row.quantity, row.revenue, '', '']),
        ...(channels.data ?? []).map(row => ['channel', '', ORDER_CHANNEL[row.channel as OrderChannel]?.text ?? row.channel, row.orders, '', row.revenue, '', '']),
        ...(hours.data ?? []).map(row => ['hour', `${row.hour}:00`, '', row.orders, '', '', '', '']),
      ]
      const csv = `\uFEFF${rows.map(row => row.map(csvCell).join(',')).join('\r\n')}`
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
      const link = document.createElement('a')
      link.href = url
      link.download = `thong-ke-${from}-${to}.csv`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      message.success('Đã xuất báo cáo CSV')
    } finally {
      setExporting(false)
    }
  }

  return <>
    <PageHeader title="Thống kê doanh thu" subtitle="Doanh thu, sản phẩm bán chạy, kênh đặt hàng, khung giờ cao điểm"
      extra={<Space wrap>
        <DatePicker.RangePicker value={range} onChange={value => { if (value?.[0] && value[1]) setRange([value[0], value[1]]) }}
          format="DD/MM/YYYY" allowClear={false} disabledDate={current => current.isAfter(dayjs(), 'day')} />
        <Button loading={exporting} disabled={!summary.data} onClick={exportCsv}>Xuất CSV</Button>
      </Space>} />
    <Space wrap style={{ marginBottom: 12 }}>
      <Typography.Text type="secondary">Khoảng nhanh:</Typography.Text>
      {[7, 30, 90, 180].map(days => <Button key={days} size="small" onClick={() => applyRecentDays(days)}>{days} ngày</Button>)}
      <Select allowClear placeholder="Kênh đặt hàng" value={channel} onChange={setChannel} options={channelOptions} style={{ width: 150 }} />
      <Select allowClear placeholder="Loại đơn" value={orderType} onChange={setOrderType} options={orderTypeOptions} style={{ width: 150 }} />
      <Input.Search allowClear placeholder="Tìm báo cáo đã lưu" onSearch={value => {
        setSavedViewId(undefined)
        setSavedViewSearch(value.trim())
      }} style={{ width: 190 }} />
      <Select allowClear placeholder="Báo cáo đã lưu" value={savedViewId} onChange={applySavedView}
        loading={savedViews.isLoading} options={(savedViews.data ?? []).map(view => ({ value: view.id, label: view.name }))} style={{ width: 190 }} />
      <Button onClick={() => openSavedViewModal()}>Lưu bộ lọc</Button>
      <Button disabled={!savedViewId} onClick={() => openSavedViewModal(savedViews.data?.find(view => view.id === savedViewId))}>Sửa báo cáo</Button>
      <Popconfirm title="Xóa báo cáo đã lưu này?" onConfirm={deleteSavedView} disabled={!savedViewId}>
        <Button danger disabled={!savedViewId}>Xóa báo cáo</Button>
      </Popconfirm>
      <Button onClick={() => Promise.all([summary.refetch(), revenue.refetch(), top.refetch(), channels.refetch(), hours.refetch()])}>Làm mới</Button>
    </Space>
    {savedViews.error && <Alert style={{ marginBottom: 12 }} type="warning" showIcon
      message="Chưa tải được báo cáo đã lưu" description={errorMessage(savedViews.error)} />}
    <ServiceGate module="Thống kê" loading={allLoading} error={pageError}>
      <Row gutter={[12, 12]}>
        <Col xs={12} lg={4}><Card><Statistic title="Doanh thu hoàn tất" value={money(summary.data?.revenue)} /></Card></Col>
        <Col xs={12} lg={4}><Card><Statistic title="Đơn hoàn tất" value={summary.data?.orders} /></Card></Col>
        <Col xs={12} lg={4}><Card><Statistic title="Giá trị trung bình" value={money(summary.data?.avgOrderValue)} /></Card></Col>
        <Col xs={12} lg={4}><Card><Statistic title="Khách có mua" value={summary.data?.customers} /></Card></Col>
        <Col xs={12} lg={4}><Card><Statistic title="Giảm giá" value={money(summary.data?.discount)} /></Card></Col>
        <Col xs={12} lg={4}><Card><Statistic title="Tỷ lệ hủy/từ chối" value={(summary.data?.cancelRate ?? 0) * 100} precision={1} suffix="%" /></Card></Col>
      </Row>
      <Card title="Doanh thu theo thời gian" style={{ marginTop: 12 }} extra={<Select value={granularity} onChange={setGranularity} options={[
        { value: 'day', label: 'Theo ngày' }, { value: 'week', label: 'Theo tuần' }, { value: 'month', label: 'Theo tháng' },
      ]} style={{ width: 130 }} />}>
        <Line height={280} data={revenue.data ?? []} xField="date" yField="revenue" point={{ size: 3 }} />
      </Card>
      <Row gutter={[12, 12]} style={{ marginTop: 12 }}>
        <Col xs={24} lg={8}><Card title="Theo kênh đặt hàng">
          <Pie height={230} data={(channels.data ?? []).map(item => ({ ...item, label: ORDER_CHANNEL[item.channel as OrderChannel]?.text ?? item.channel }))}
            angleField="revenue" colorField="label" innerRadius={0.6} />
          <Table size="small" rowKey="channel" pagination={false} dataSource={channels.data ?? []} columns={[
            { title: 'Kênh', dataIndex: 'channel', render: (value: string) => ORDER_CHANNEL[value as OrderChannel]?.text ?? value },
            { title: 'Đơn', dataIndex: 'orders', sorter: (a, b) => a.orders - b.orders },
            { title: 'Doanh thu', dataIndex: 'revenue', render: money, sorter: (a, b) => a.revenue - b.revenue },
          ]} />
        </Card></Col>
        <Col xs={24} lg={16}><Card title="Khung giờ có nhiều đơn">
          <Column height={260} data={(hours.data ?? []).map(row => ({ ...row, hour: `${row.hour}h` }))} xField="hour" yField="orders" />
        </Card></Col>
      </Row>
      <Card title="Cà phê bán chạy" style={{ marginTop: 12 }} extra={<Space wrap>
        <Select allowClear placeholder="Tất cả danh mục" value={categoryId} onChange={setCategoryId}
          loading={categories.isLoading} options={(categories.data ?? []).map(item => ({ value: item.id, label: item.name }))} style={{ width: 180 }} />
        <Select value={topN} onChange={setTopN} options={[10, 20, 50, 100].map(value => ({ value, label: `Top ${value}` }))} style={{ width: 110 }} />
        <Input.Search allowClear value={search} onChange={event => setSearch(event.target.value)} placeholder="Tìm cà phê" style={{ width: 190 }} />
      </Space>}>
        <Table<TopCoffee> size="small" rowKey="coffeeId" dataSource={filteredTop} pagination={{ pageSize: 10, showSizeChanger: true, pageSizeOptions: [10, 20, 50] }}
          columns={[{ title: '#', render: (_, __, index) => index + 1, width: 50 },
            { title: 'Cà phê', dataIndex: 'name', sorter: (a, b) => a.name.localeCompare(b.name, 'vi') },
            { title: 'Số ly', dataIndex: 'quantity', sorter: (a, b) => a.quantity - b.quantity },
            { title: 'Doanh thu', dataIndex: 'revenue', render: money, sorter: (a, b) => a.revenue - b.revenue }]}/>
      </Card>
      <Card title="Lịch sử snapshot KPI hằng ngày" style={{ marginTop: 12 }}
        extra={<Button loading={rebuildingSnapshot} onClick={rebuildYesterdaySnapshot}>Tạo lại snapshot hôm qua</Button>}>
        {dailySnapshots.error
          ? <Alert type="warning" showIcon message="Chưa tải được snapshot KPI" description={errorMessage(dailySnapshots.error)} />
          : <Table<StatsDailySnapshot> size="small" rowKey="date" loading={dailySnapshots.isLoading}
              dataSource={dailySnapshots.data ?? []} pagination={{ pageSize: 10, showSizeChanger: true, pageSizeOptions: [10, 20, 50] }}
              locale={{ emptyText: 'Job chưa ghi nhận snapshot trong khoảng ngày này' }}
              columns={[
                { title: 'Ngày', dataIndex: 'date', render: (value: string) => dayjs(value).format('DD/MM/YYYY'), sorter: (a, b) => a.date.localeCompare(b.date) },
                { title: 'Đơn hoàn tất', dataIndex: 'orders', sorter: (a, b) => a.orders - b.orders },
                { title: 'Doanh thu', dataIndex: 'revenue', render: money, sorter: (a, b) => a.revenue - b.revenue },
                { title: 'Giá trị TB/đơn', dataIndex: 'averageOrderValue', render: money, sorter: (a, b) => a.averageOrderValue - b.averageOrderValue },
                { title: 'Khách mua', dataIndex: 'customers', sorter: (a, b) => a.customers - b.customers },
                { title: 'Tỷ lệ hủy/từ chối', dataIndex: 'cancelRate', render: (value: number) => `${(value * 100).toFixed(1)}%`, sorter: (a, b) => a.cancelRate - b.cancelRate },
                { title: 'Tạo lúc', dataIndex: 'generatedAt', render: (value: string) => dayjs(value).format('DD/MM/YYYY HH:mm') },
              ]} />}
        <Typography.Text type="secondary">Job tự lưu số liệu ngày trước lúc 00:10 theo giờ Việt Nam; quản trị viên có thể tạo lại snapshot hôm qua.</Typography.Text>
      </Card>
    </ServiceGate>
    <Modal open={viewModalOpen} title={editingViewId ? 'Sửa báo cáo đã lưu' : 'Lưu bộ lọc báo cáo'}
      okText={editingViewId ? 'Cập nhật' : 'Lưu'} cancelText="Hủy" confirmLoading={savingView}
      onCancel={() => setViewModalOpen(false)} onOk={saveView}>
      <Typography.Paragraph type="secondary">Báo cáo sẽ lưu khoảng ngày, nhóm thời gian, kênh, loại đơn, danh mục và số món Top hiện tại.</Typography.Paragraph>
      <Input maxLength={100} showCount value={viewName} onChange={event => setViewName(event.target.value)}
        onPressEnter={saveView} placeholder="Ví dụ: Doanh thu mang đi tháng này" />
    </Modal>
  </>
}
