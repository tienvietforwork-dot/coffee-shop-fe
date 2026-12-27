import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { App, Button, Card, DatePicker, Input, InputNumber, Row, Col, Select, Space, Statistic, Switch, Table, Tabs, Typography, Alert } from 'antd'
import { Column } from '@ant-design/charts'
import dayjs, { type Dayjs } from 'dayjs'
import { merchandisingAnalyticsApi, type AnalyticsRow } from '@/api/merchandisingAnalytics'
import { errorMessage } from '@/api/client'
import { PageHeader } from '../components/PageHeader'
import { ServiceGate } from '../components/ServiceGate'

const money = (v: unknown) => `${Number(v ?? 0).toLocaleString('vi-VN', { maximumFractionDigits: 0 })}đ`
const n = (v: unknown) => Number(v ?? 0)
function dataTable(rows: AnalyticsRow[], fields: { title: string; dataIndex: string; money?: boolean }[], id: string, pageSize: number) {
    return <Table<AnalyticsRow> rowKey={r => String(r[id])} dataSource={rows} size="small" pagination={{ pageSize, showSizeChanger: true, pageSizeOptions: [8, 15, 30] }} scroll={{ x: 700 }} columns={fields.map(f => ({
      title: f.title,
      dataIndex: f.dataIndex,
      sorter: (a: AnalyticsRow, b: AnalyticsRow) => {
        const left = a[f.dataIndex]
        const right = b[f.dataIndex]
        if (typeof left === 'number' && typeof right === 'number') return left - right
        return String(left ?? '').localeCompare(String(right ?? ''), 'vi')
      },
      render: (v: unknown) => f.money ? money(v) : String(v ?? 0),
    }))} />
}
export function MerchandisingAnalyticsPage() {
    const { message } = App.useApp()
    const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs().subtract(29, 'day'), dayjs()])
    const [exporting, setExporting] = useState(false)
    const [search, setSearch] = useState('')
    const [minUnits, setMinUnits] = useState<number>()
    const [minImpressions, setMinImpressions] = useState<number>()
    const [minClicks, setMinClicks] = useState<number>()
    const [pageSize, setPageSize] = useState(8)
    const [engagementMetric, setEngagementMetric] = useState<'impressions' | 'clicks' | 'add_to_cart'>('clicks')
    const [comparePrevious, setComparePrevious] = useState(false)
    function applyRecentDays(days: number) {
      setRange([dayjs().subtract(days - 1, 'day'), dayjs()])
    }
    const from = range[0].format('YYYY-MM-DD'), to = range[1].format('YYYY-MM-DD')
    const { data, error, isLoading } = useQuery({ queryKey: ['merch-analytics', from, to], queryFn: () => merchandisingAnalyticsApi.report(from, to), retry: false })
    const periodDays = range[1].diff(range[0], 'day') + 1
    const previousTo = range[0].subtract(1, 'day')
    const previousFrom = previousTo.subtract(periodDays - 1, 'day')
    const previous = useQuery({ queryKey: ['merch-analytics-previous', previousFrom.format('YYYY-MM-DD'), previousTo.format('YYYY-MM-DD')], queryFn: () => merchandisingAnalyticsApi.report(previousFrom.format('YYYY-MM-DD'), previousTo.format('YYYY-MM-DD')), enabled: comparePrevious, retry: false })
    async function exportCsv() { try { setExporting(true); await merchandisingAnalyticsApi.exportCsv(from, to); message.success('Đã xuất CSV') } catch (e) { message.error(errorMessage(e)) } finally { setExporting(false) } }
    const query = search.trim().toLocaleLowerCase()
    const nameMatches = (row: AnalyticsRow, field: string) => !query || String(row[field] ?? '').toLocaleLowerCase().includes(query)
    const visibleProducts = (data?.products ?? []).filter(row => nameMatches(row, 'coffee_name') && n(row.units_sold) >= (minUnits ?? 0))
    const visibleBundles = (data?.bundles ?? []).filter(row => nameMatches(row, 'bundle_name') && n(row.units_sold) >= (minUnits ?? 0))
    const visibleUpsell = (data?.upsell ?? []).filter(row => nameMatches(row, 'rule_name') && n(row.impressions) >= (minImpressions ?? 0) && n(row.accepts) >= (minClicks ?? 0))
    const visibleRecommendations = (data?.recommendations ?? []).filter(row => nameMatches(row, 'rule_name') && n(row.impressions) >= (minImpressions ?? 0) && n(row.clicks) >= (minClicks ?? 0))
    function exportVisibleRows() {
      const sections: [string, AnalyticsRow[]][] = [['placementSections', data?.placementSections ?? []], ['products', visibleProducts], ['bundles', visibleBundles], ['upsell', visibleUpsell], ['recommendations', visibleRecommendations]]
      const fields = [...new Set(sections.flatMap(([, rows]) => rows.flatMap(row => Object.keys(row))))]
      const lines: unknown[][] = [['section', ...fields], ...sections.flatMap(([section, rows]) => rows.map(row => [section, ...fields.map(field => row[field] ?? '')]))]
      const csvCell = (value: unknown) => {
        let text = value == null ? '' : String(value)
        if (/^[=+@-]/.test(text)) text = `'${text}`
        return `"${text.replaceAll('"', '""')}"`
      }
      const blob = new Blob([`\uFEFF${lines.map(row => row.map(csvCell).join(',')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `merchandising-da-loc-${from}-${to}.csv`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      message.success('Đã xuất các dòng báo cáo đang lọc')
    }
    const common = [{ title: 'Quy tắc', dataIndex: 'rule_name' }, { title: 'Hiển thị', dataIndex: 'impressions' }, { title: 'Click', dataIndex: 'clicks' }]
    const rate = (r: AnalyticsRow, key: string) => n(r.impressions) ? `${(n(r[key]) / n(r.impressions) * 100).toFixed(1)}%` : '—'
    return <><PageHeader title="Merchandising Analytics" subtitle="Đánh giá trưng bày, combo và các sự kiện tương tác (dữ liệu thực, không suy diễn doanh thu)" extra={<><DatePicker.RangePicker value={range} allowClear={false} format="DD/MM/YYYY" disabledDate={current => current.isAfter(dayjs(), 'day')} onChange={v => { if (v?.[0] && v[1]) setRange([v[0], v[1]]) }} /> <Button type="primary" loading={exporting} disabled={!data} onClick={exportCsv}>Xuất CSV</Button></>} /><ServiceGate module="Thống kê" loading={isLoading} error={error}>{data && <><Row gutter={[12, 12]}><Col xs={24} md={8}><Card><Statistic title="Đơn hoàn tất" value={n(data.orders.orders)} /></Card></Col><Col xs={24} md={8}><Card><Statistic title="Doanh thu đơn hoàn tất" value={money(data.orders.revenue)} /></Card></Col><Col xs={24} md={8}><Card><Statistic title="Giá trị đơn trung bình" value={money(data.orders.aov)} /></Card></Col></Row><Alert style={{ margin: '14px 0' }} type="info" showIcon message="Phạm vi đo lường" description={data.note} /><Space wrap style={{ margin: '0 0 12px' }}><Typography.Text type="secondary">Khoảng nhanh:</Typography.Text>{[7, 30, 90, 180].map(days => <Button key={days} size="small" onClick={() => applyRecentDays(days)}>{days} ngày</Button>)}<Switch checked={comparePrevious} onChange={setComparePrevious} /><Typography.Text>So sánh với {periodDays} ngày liền trước</Typography.Text>{comparePrevious && previous.isFetching && <Typography.Text type="secondary">Đang tải kỳ trước…</Typography.Text>}{comparePrevious && previous.data && <Typography.Text>Đơn: {n(data.orders.orders).toLocaleString('vi-VN')} so với {n(previous.data.orders.orders).toLocaleString('vi-VN')} · Doanh thu: {money(data.orders.revenue)} so với {money(previous.data.orders.revenue)} · AOV: {money(data.orders.aov)} so với {money(previous.data.orders.aov)}</Typography.Text>}</Space><Space wrap style={{ display: 'flex', marginBottom: 12 }}><Input.Search allowClear value={search} onChange={e => setSearch(e.target.value)} placeholder="Tìm sản phẩm, combo hoặc quy tắc" style={{ maxWidth: 360 }} /><InputNumber min={0} value={minUnits} onChange={value => setMinUnits(value ?? undefined)} placeholder="Số lượng bán từ" /><InputNumber min={0} value={minImpressions} onChange={value => setMinImpressions(value ?? undefined)} placeholder="Lượt hiển thị từ" /><InputNumber min={0} value={minClicks} onChange={value => setMinClicks(value ?? undefined)} placeholder="Lượt chọn/click từ" /><Select value={pageSize} onChange={setPageSize} options={[8, 15, 30].map(value => ({ value, label: `${value} dòng/trang` }))} /><Button onClick={() => { setSearch(''); setMinUnits(undefined); setMinImpressions(undefined); setMinClicks(undefined) }}>Xóa lọc</Button><Button disabled={!data} onClick={exportVisibleRows}>Xuất dữ liệu đang lọc</Button></Space><Tabs items={[
        { key: 'products', label: '1–4. Sản phẩm & bán hàng', children: <><Card title="Hiệu quả theo khu vực trưng bày" style={{ marginBottom: 12 }}><Typography.Paragraph type="secondary">Doanh thu được tính khi khách mở món từ khu vực trưng bày và dòng món đó nằm trong đơn COMPLETED.</Typography.Paragraph>{dataTable(data.placementSections ?? [], [{ title: 'Khu vực', dataIndex: 'section' }, { title: 'Lượt hiển thị', dataIndex: 'impressions' }, { title: 'Lượt chọn', dataIndex: 'clicks' }, { title: 'Đơn quy kết', dataIndex: 'attributed_orders' }, { title: 'Số món', dataIndex: 'attributed_units' }, { title: 'Doanh thu quy kết', dataIndex: 'attributed_revenue', money: true }], 'section', pageSize)}</Card><Card title="Sản phẩm bán được">{dataTable(visibleProducts, [{ title: 'Sản phẩm', dataIndex: 'coffee_name' }, { title: 'Số lượng', dataIndex: 'units_sold' }, { title: 'Đơn hoàn tất', dataIndex: 'completed_orders' }, { title: 'Doanh thu dòng sản phẩm', dataIndex: 'line_revenue', money: true }], 'coffee_id', pageSize)}</Card></> },
        { key: 'bundle', label: '5. Combo', children: <Card title="Doanh số combo hiện có (đơn hoàn tất)">
          <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>
            Chỉ gồm combo chưa xóa. Combo chưa phát sinh đơn trong khoảng thời gian đã chọn vẫn được giữ với số lượng và doanh thu bằng 0.
          </Typography.Text>
          {dataTable(visibleBundles, [{ title: 'Combo', dataIndex: 'bundle_name' }, { title: 'Số lượng bán', dataIndex: 'units_sold' }, { title: 'Doanh thu', dataIndex: 'revenue', money: true }], 'bundle_id', pageSize)}
        </Card> },
        { key: 'suggestions', label: '7, 9. Gợi ý sản phẩm', children: <>
          <Card title="Gợi ý sản phẩm theo cặp món" style={{ marginBottom: 12 }}>
            <Table rowKey="rule_id" dataSource={visibleUpsell} size="small" columns={[{ title: 'Quy tắc', dataIndex: 'rule_name', sorter:(a,b)=>String(a.rule_name??'').localeCompare(String(b.rule_name??''),'vi') }, { title: 'Lượt hiển thị', dataIndex: 'impressions', sorter:(a,b)=>n(a.impressions)-n(b.impressions) }, { title: 'Lượt khách chọn', dataIndex: 'accepts', sorter:(a,b)=>n(a.accepts)-n(b.accepts) }, { title: 'Tỷ lệ chọn', render: (_, r) => rate(r, 'accepts'), sorter:(a,b)=>n(a.accepts)/Math.max(1,n(a.impressions))-n(b.accepts)/Math.max(1,n(b.impressions)) }]} pagination={{ pageSize, showSizeChanger: true, pageSizeOptions: [8, 15, 30] }} />
          </Card>
          <Card title="Gợi ý theo sản phẩm, danh mục và độ tương tự" extra={<Select value={engagementMetric} onChange={setEngagementMetric} options={[{ value: 'impressions', label: 'Lượt hiển thị' }, { value: 'clicks', label: 'Lượt click' }, { value: 'add_to_cart', label: 'Lượt thêm giỏ' }]} style={{ width: 170 }} />}>
            <Column height={260} data={[...visibleRecommendations].sort((a, b) => n(b[engagementMetric]) - n(a[engagementMetric])).slice(0, 10).map(row => ({ rule: String(row.rule_name ?? ''), value: n(row[engagementMetric]) }))} xField="rule" yField="value" />
            <Table rowKey="rule_id" dataSource={visibleRecommendations} size="small" scroll={{ x: 1100 }} columns={[{...common[0], sorter:(a,b)=>String(a.rule_name??'').localeCompare(String(b.rule_name??''),'vi')}, {...common[1], sorter:(a,b)=>n(a.impressions)-n(b.impressions)}, {...common[2], sorter:(a,b)=>n(a.clicks)-n(b.clicks)}, { title: 'Thêm giỏ', dataIndex: 'add_to_cart', sorter:(a,b)=>n(a.add_to_cart)-n(b.add_to_cart) }, { title: 'Đơn hoàn tất', dataIndex: 'attributed_orders', sorter:(a,b)=>n(a.attributed_orders)-n(b.attributed_orders) }, { title: 'Món đã bán', dataIndex: 'attributed_units', sorter:(a,b)=>n(a.attributed_units)-n(b.attributed_units) }, { title: 'Doanh thu quy kết', dataIndex: 'attributed_revenue', render: money, sorter:(a,b)=>n(a.attributed_revenue)-n(b.attributed_revenue) }, { title: 'Chuyển đổi', dataIndex: 'conversion_rate', render: (v: unknown) => `${(n(v)*100).toFixed(1)}%`, sorter:(a,b)=>n(a.conversion_rate)-n(b.conversion_rate) }, { title: 'CTR', render: (_, r) => rate(r, 'clicks'), sorter:(a,b)=>n(a.clicks)/Math.max(1,n(a.impressions))-n(b.clicks)/Math.max(1,n(b.impressions)) }]} pagination={{ pageSize, showSizeChanger: true, pageSizeOptions: [8, 15, 30] }} />
          </Card>
        </> },
        { key: 'limits', label: '8–10. AOV, đối chiếu & xuất', children: <Card><Typography.Paragraph>Đơn recommendation được quy kết khi mã lượt hiển thị được giữ theo món trong giỏ và đơn hàng đạt trạng thái COMPLETED. Báo cáo phía trên tính tỷ lệ chuyển đổi theo lượt hiển thị đã gắn với đơn hoàn tất. AOV gia tăng so với nhóm đối chứng chưa được đo.</Typography.Paragraph><Typography.Paragraph>Chọn khoảng ngày và bấm <b>Xuất CSV</b> để tải số liệu nguồn hiện có phục vụ đối chiếu.</Typography.Paragraph></Card> }
    ]} /></>}</ServiceGate></>
}
