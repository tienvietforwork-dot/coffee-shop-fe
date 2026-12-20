import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { App, Button, Card, Col, DatePicker, Input, InputNumber, Row, Select, Space, Statistic, Switch, Table, Tabs, Typography } from 'antd'
import { Column, Line } from '@ant-design/charts'
import dayjs, { type Dayjs } from 'dayjs'
import { customerAnalyticsApi, type GroupComparison, type Spender } from '@/api/customerAnalytics'
import { errorMessage } from '@/api/client'
import { money } from '@/lib/format'
import { PageHeader } from '../components/PageHeader'
import { ServiceGate } from '../components/ServiceGate'

const csvCell = (value: unknown) => {
  let text = value == null ? '' : String(value)
  if (/^[=+@-]/.test(text)) text = `'${text}`
  return `"${text.replaceAll('"', '""')}"`
}

export function CustomerAnalyticsPage() {
  const { message } = App.useApp()
  const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs().subtract(179, 'day'), dayjs()])
  const [exporting, setExporting] = useState(false)
  const [spenderSearch, setSpenderSearch] = useState('')
  const [groupSearch, setGroupSearch] = useState('')
  const [topN, setTopN] = useState(20)
  const [minOrders, setMinOrders] = useState<number>()
  const [minSpent, setMinSpent] = useState<number>()
  const [maxSpent, setMaxSpent] = useState<number>()
  const [lastDays, setLastDays] = useState<number>()
  const [groupMetric, setGroupMetric] = useState<'revenue' | 'orders' | 'members' | 'buying_customers'>('revenue')
  const [comparePrevious, setComparePrevious] = useState(false)
  const from = range[0].format('YYYY-MM-DD')
  const to = range[1].format('YYYY-MM-DD')
  const { data, isLoading, error } = useQuery({
    queryKey: ['customer-analytics', from, to],
    queryFn: () => customerAnalyticsApi.report(from, to),
    retry: false,
  })
  const periodDays = range[1].diff(range[0], 'day') + 1
  const previousTo = range[0].subtract(1, 'day')
  const previousFrom = previousTo.subtract(periodDays - 1, 'day')
  const previousReport = useQuery({
    queryKey: ['customer-analytics-previous', previousFrom.format('YYYY-MM-DD'), previousTo.format('YYYY-MM-DD')],
    queryFn: () => customerAnalyticsApi.report(previousFrom.format('YYYY-MM-DD'), previousTo.format('YYYY-MM-DD')),
    enabled: comparePrevious,
    retry: false,
  })
  async function exportReport() {
    try {
      setExporting(true)
      await customerAnalyticsApi.exportCsv(from, to)
      message.success('Đã xuất báo cáo CSV')
    } catch (e) {
      message.error(errorMessage(e))
    } finally {
      setExporting(false)
    }
  }
  function applyRecentDays(days: number) {
    setRange([dayjs().subtract(days - 1, 'day'), dayjs()])
  }
  const lastOrderCutoff = lastDays ? range[1].subtract(lastDays - 1, 'day').startOf('day') : null
  const filteredSpenders = (data?.spending ?? []).filter(customer => {
    const matchesSearch = `${customer.customer_name} ${customer.phone}`.toLocaleLowerCase().includes(spenderSearch.trim().toLocaleLowerCase())
    const matchesOrders = minOrders == null || customer.orders >= minOrders
    const matchesMinSpend = minSpent == null || customer.total_spent >= minSpent
    const matchesMaxSpend = maxSpent == null || customer.total_spent <= maxSpent
    const matchesLastOrder = !lastOrderCutoff || (customer.last_order_at && dayjs(customer.last_order_at).isAfter(lastOrderCutoff.subtract(1, 'millisecond')))
    return matchesSearch && matchesOrders && matchesMinSpend && matchesMaxSpend && matchesLastOrder
  }).slice(0, topN)
  const filteredGroups = (data?.groups ?? []).filter(group => group.group_name
    .toLocaleLowerCase().includes(groupSearch.trim().toLocaleLowerCase()))
  function exportFilteredSpenders() {
    const rows: unknown[][] = [
      ['customer_id', 'customer_name', 'phone', 'orders', 'total_spent', 'avg_order_value', 'last_order_at'],
      ...filteredSpenders.map(customer => [customer.customer_id, customer.customer_name, customer.phone, customer.orders,
        customer.total_spent, customer.avg_order_value, customer.last_order_at]),
    ]
    const blob = new Blob([`\uFEFF${rows.map(row => row.map(csvCell).join(',')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `khach-chi-tieu-${from}-${to}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    message.success('Đã xuất danh sách khách đang lọc')
  }
  return <>
    <PageHeader title="Phân tích hành vi & tăng trưởng khách hàng" subtitle="Use case 94–98 · Phân tích theo đơn hoàn tất và nhóm khách hàng"
      extra={<><DatePicker.RangePicker value={range} allowClear={false} format="DD/MM/YYYY"
        onChange={v => { if (v?.[0] && v[1]) setRange([v[0], v[1]]) }} />{' '}
        <Button type="primary" loading={exporting} disabled={!data} onClick={exportReport}>Xuất báo cáo CSV</Button></>} />
    <Space wrap style={{ marginBottom: 12 }}>
      <Typography.Text type="secondary">Khoảng nhanh:</Typography.Text>
      {[7, 30, 90, 180].map(days => <Button key={days} size="small" onClick={() => applyRecentDays(days)}>{days} ngày</Button>)}
    </Space>
    <ServiceGate module="Thống kê" loading={isLoading} error={error}>
      {data && <>
        <Row gutter={[16,16]}>
          <Col xs={12} md={8}><Card><Statistic title="Đơn hàng hoàn tất (có khách)" value={data.orders} /></Card></Col>
          <Col xs={12} md={8}><Card><Statistic title="Doanh thu từ khách định danh" value={money(data.revenue)} /></Card></Col>
          <Col xs={24} md={8}><Card><Statistic title="Giá trị trung bình / đơn" value={money(data.orders ? data.revenue/data.orders : 0)} /></Card></Col>
        </Row>
        <Card size="small" style={{ marginTop: 12 }}>
          <Space wrap>
            <Switch checked={comparePrevious} onChange={setComparePrevious} />
            <Typography.Text>So sánh với {periodDays} ngày liền trước</Typography.Text>
            {comparePrevious && previousReport.isFetching && <Typography.Text type="secondary">Đang tải kỳ trước…</Typography.Text>}
            {comparePrevious && previousReport.data && <>
              <Typography.Text>Đơn: {data.orders.toLocaleString('vi-VN')} so với {previousReport.data.orders.toLocaleString('vi-VN')}</Typography.Text>
              <Typography.Text>Doanh thu: {money(data.revenue)} so với {money(previousReport.data.revenue)}</Typography.Text>
            </>}
          </Space>
        </Card>
        <Tabs style={{marginTop:16}} items={[
          {key:'trends',label:'94. Xu hướng mua',children:<Card title="Đơn hàng & khách mua theo tháng">
            {data.trends.length ? <><Line height={270} data={data.trends.flatMap(r=>[
              {month:r.month, metric:'Số đơn', value:r.orders},
              {month:r.month, metric:'Khách mua', value:r.buyers},
            ])} xField="month" yField="value" colorField="metric" />
            <Table size="small" rowKey="month" dataSource={data.trends} pagination={false} columns={[
              {title:'Tháng',dataIndex:'month', sorter:(a,b)=>a.month.localeCompare(b.month)},
              {title:'Đơn',dataIndex:'orders', sorter:(a,b)=>a.orders-b.orders},
              {title:'Khách mua',dataIndex:'buyers', sorter:(a,b)=>a.buyers-b.buyers},
              {title:'Doanh thu',dataIndex:'revenue',render:money, sorter:(a,b)=>a.revenue-b.revenue},
              {title:'Giá trị TB/đơn',dataIndex:'avg_order_value',render:money, sorter:(a,b)=>a.avg_order_value-b.avg_order_value},
            ]}/></> : <Typography.Text type="secondary">Chưa có đơn hoàn tất trong khoảng đã chọn.</Typography.Text>}
          </Card>},
          {key:'spending',label:'95. Chi tiêu khách',children:<Card title="Tối đa 500 khách có chi tiêu cao nhất">
            <Space wrap style={{ display: 'flex', marginBottom: 12 }}>
              <Input.Search allowClear value={spenderSearch} onChange={e => setSpenderSearch(e.target.value)} placeholder="Tìm theo tên hoặc số điện thoại" style={{ maxWidth: 360 }} />
              <Select aria-label="Số khách hiển thị" value={topN} onChange={setTopN} options={[10, 20, 50, 100].map(count => ({ value: count, label: `Hiện ${count} khách` }))} />
              <InputNumber min={1} value={minOrders} onChange={value => setMinOrders(value ?? undefined)} placeholder="Đơn tối thiểu" />
              <InputNumber min={0} value={minSpent} onChange={value => setMinSpent(value ?? undefined)} placeholder="Chi tiêu từ" />
              <InputNumber min={0} value={maxSpent} onChange={value => setMaxSpent(value ?? undefined)} placeholder="Chi tiêu đến" />
              <Select allowClear placeholder="Mua trong cuối khoảng" value={lastDays} onChange={value => setLastDays(value)} options={[7, 30, 90].map(days => ({ value: days, label: `${days} ngày cuối` }))} />
              <Button onClick={() => { setSpenderSearch(''); setMinOrders(undefined); setMinSpent(undefined); setMaxSpent(undefined); setLastDays(undefined) }}>Xóa lọc</Button>
              <Button disabled={!filteredSpenders.length} onClick={exportFilteredSpenders}>Xuất danh sách đang lọc</Button>
            </Space>
            <Table<Spender> size="small" rowKey="customer_id" dataSource={filteredSpenders} scroll={{x:750}} pagination={{pageSize:10, showSizeChanger:true, pageSizeOptions:[10,20,50,100]}}
              columns={[{title:'Khách hàng',dataIndex:'customer_name', sorter:(a,b)=>a.customer_name.localeCompare(b.customer_name)},
                {title:'Điện thoại',dataIndex:'phone', sorter:(a,b)=>a.phone.localeCompare(b.phone)},
                {title:'Đơn',dataIndex:'orders', sorter:(a,b)=>a.orders-b.orders},
                {title:'Tổng chi',dataIndex:'total_spent',render:money, sorter:(a,b)=>a.total_spent-b.total_spent},
                {title:'TB/đơn',dataIndex:'avg_order_value',render:money, sorter:(a,b)=>a.avg_order_value-b.avg_order_value},
                {title:'Mua gần nhất',dataIndex:'last_order_at',render:(v:string)=>v?dayjs(v).format('DD/MM/YYYY'):'', sorter:(a,b)=>a.last_order_at.localeCompare(b.last_order_at)}]}/>
          </Card>},
          {key:'groups',label:'96. So sánh nhóm',children:<Card title="Hiệu quả theo nhóm CRM">
            <Input.Search allowClear value={groupSearch} onChange={e => setGroupSearch(e.target.value)} placeholder="Tìm tên nhóm CRM" style={{ maxWidth: 360, marginBottom: 12 }} />
            <Select value={groupMetric} onChange={setGroupMetric} options={[{value:'revenue',label:'Doanh thu'}, {value:'orders',label:'Số đơn'}, {value:'members',label:'Thành viên'}, {value:'buying_customers',label:'Khách mua'}]} style={{ width: 180, marginBottom: 12 }} />
            {filteredGroups.length > 0 && <Column height={280} data={filteredGroups.map(g=>({name:g.group_name,value:Number(g[groupMetric])}))} xField="name" yField="value"/>}
            <Table<GroupComparison> size="small" rowKey="group_id" dataSource={filteredGroups} pagination={{pageSize:10}} scroll={{x:800}}
              columns={[{title:'Nhóm',dataIndex:'group_name', sorter:(a,b)=>a.group_name.localeCompare(b.group_name)},
                {title:'Thành viên',dataIndex:'members', sorter:(a,b)=>a.members-b.members},
                {title:'Khách mua',dataIndex:'buying_customers', sorter:(a,b)=>a.buying_customers-b.buying_customers},
                {title:'Số đơn',dataIndex:'orders', sorter:(a,b)=>a.orders-b.orders},
                {title:'Doanh thu',dataIndex:'revenue',render:money, sorter:(a,b)=>a.revenue-b.revenue},
                {title:'TB/đơn',dataIndex:'avg_order_value',render:money, sorter:(a,b)=>a.avg_order_value-b.avg_order_value}]}/>
            <Typography.Text type="secondary">Một khách có thể thuộc nhiều nhóm; doanh thu nhóm có thể trùng nhau.</Typography.Text>
          </Card>},
          {key:'growth',label:'97. Tăng trưởng',children:<Card title="Khách đăng ký mới theo tháng">
            {data.growth.length>0 && <Column height={280} data={data.growth.flatMap(g=>[
              {month:g.month,metric:'Đăng ký mới',value:g.new_customers},
              {month:g.month,metric:'Đã mua',value:g.converted_customers},
            ])} xField="month" yField="value" colorField="metric" group />}
            <Table size="small" rowKey="month" pagination={false} dataSource={data.growth} columns={[
              {title:'Tháng',dataIndex:'month', sorter:(a,b)=>a.month.localeCompare(b.month)},
              {title:'Khách mới',dataIndex:'new_customers', sorter:(a,b)=>a.new_customers-b.new_customers},
              {title:'Khách mới đã mua',dataIndex:'converted_customers', sorter:(a,b)=>a.converted_customers-b.converted_customers},
              {title:'Tỷ lệ chuyển đổi',render:(_, row)=>row.new_customers ? `${(row.converted_customers / row.new_customers * 100).toFixed(1)}%` : '—', sorter:(a,b)=>(a.new_customers ? a.converted_customers/a.new_customers : 0)-(b.new_customers ? b.converted_customers/b.new_customers : 0)}]}/>
          </Card>},
        ]}/>
        <Typography.Paragraph type="secondary" style={{marginTop:10}}>{data.note}</Typography.Paragraph>
      </>}
    </ServiceGate>
  </>
}
