import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button, Card, Col, DatePicker, Row, Select, Space, Statistic, Table, Tabs, Typography, message } from 'antd'
import { DownloadOutlined } from '@ant-design/icons'
import { Column, Bar } from '@ant-design/charts'
import dayjs, { type Dayjs } from 'dayjs'
import { crmApi, crmFeedbackLabel } from '@/api/crm'
import { date, dateTime, money } from '@/lib/format'
import { PageHeader } from '../../components/PageHeader'
import { ServiceGate } from '../../components/ServiceGate'

export function InsightsPage() {
  const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs().subtract(11, 'month').startOf('month'), dayjs()])
  const fromDate = range[0].format('YYYY-MM-DD')
  const toDate = range[1].format('YYYY-MM-DD')
  const { data, isLoading, error } = useQuery({ queryKey: ['crm-insights', fromDate, toDate], queryFn: () => crmApi.insights(fromDate, toDate), retry: false })
  const { data: groups = [] } = useQuery({ queryKey: ['crm-groups'], queryFn: crmApi.groups, retry: false })
  const [groupIds, setGroupIds] = useState<number[]>([])
  const comparison = useQuery({
    queryKey: ['crm-group-comparison', groupIds, fromDate, toDate],
    queryFn: () => crmApi.compareGroups(groupIds, fromDate, toDate),
    enabled: groupIds.length >= 2,
    retry: false,
  })
  const rfm = useQuery({ queryKey: ['crm-rfm', fromDate, toDate], queryFn: () => crmApi.advancedRfm(fromDate, toDate), enabled: !!data, retry: false })
  const peaks = useQuery({ queryKey: ['crm-purchase-peaks', fromDate, toDate], queryFn: () => crmApi.purchasePeaks(fromDate, toDate), enabled: !!data, retry: false })
  const cohorts = useQuery({ queryKey: ['crm-repurchase-cohorts', fromDate, toDate], queryFn: () => crmApi.repurchaseCohorts(fromDate, toDate, 12), enabled: !!data, retry: false })
  const staffCare = useQuery({ queryKey: ['crm-staff-care', fromDate, toDate], queryFn: () => crmApi.staffCareReport(fromDate, toDate), enabled: !!data, retry: false })
  const clv = useQuery({ queryKey: ['crm-clv-estimates'], queryFn: () => crmApi.clvEstimates(100), enabled: !!data, retry: false })

  const growthData = data?.growth.flatMap((g) => [
    { month: g.month, type: 'Hồ sơ mới', value: g.newCustomers },
    { month: g.month, type: 'Khách mua', value: g.activeCustomers },
    { month: g.month, type: 'Mua lần đầu', value: g.firstTimeBuyers },
    { month: g.month, type: 'Mua quay lại', value: g.returningCustomers },
  ]) ?? []
  const feedbackTrendData = data?.feedbackTrends.flatMap((r) => [
    { period: dayjs(r.periodStart).format('YYYY-MM'), type: 'Khiếu nại', value: r.complaints },
    { period: dayjs(r.periodStart).format('YYYY-MM'), type: 'Góp ý', value: r.suggestions },
    { period: dayjs(r.periodStart).format('YYYY-MM'), type: 'Khen ngợi', value: r.praises },
  ]) ?? []

  const comparisonCard = (
    <Card title="So sánh nhóm khách hàng trong kỳ đã chọn">
      <Space direction="vertical" style={{ width: '100%' }}>
        <Select mode="multiple" allowClear value={groupIds} onChange={(ids: number[]) => {
          if (ids.length > 20) { message.warning('Chỉ so sánh tối đa 20 nhóm'); return }
          setGroupIds(ids)
        }}
          placeholder="Chọn từ 2 đến 20 nhóm để so sánh" style={{ width: '100%' }} maxTagCount="responsive"
          options={groups.map((g) => ({ value: g.id, label: g.name }))} />
        {groupIds.length < 2
          ? <Typography.Text type="secondary">Chọn ít nhất hai nhóm để xem thống kê mua hàng, tương tác và phản hồi.</Typography.Text>
          : <Table size="small" rowKey="groupId" loading={comparison.isLoading} dataSource={comparison.data ?? []} pagination={false}
              columns={[{ title: 'Nhóm', dataIndex: 'groupName' }, { title: 'Số thành viên', dataIndex: 'memberCount' }, { title: 'Chi tiêu', dataIndex: 'totalSpend', render: money }, { title: 'Số đơn', dataIndex: 'totalOrders' }, { title: 'TB / đơn', dataIndex: 'averageOrderValue', render: money }, { title: 'Danh mục yêu thích', dataIndex: 'favoriteCategory', render: (v) => v || '—' }, { title: 'Cà phê yêu thích', dataIndex: 'favoriteCoffee', render: (v) => v || '—' }, { title: 'Tương tác', dataIndex: 'interactionCount' }, { title: 'Phản hồi', dataIndex: 'feedbackCount' }]} />}
      </Space>
    </Card>
  )

  return (
    <>
      <PageHeader title="Phân tích khách hàng" subtitle="Tăng trưởng, hành vi mua, giá trị, sở thích và nguy cơ rời bỏ"
        extra={<Space wrap><DatePicker.RangePicker value={range} onChange={(v) => { if (v?.[0] && v[1]) setRange([v[0], v[1]]) }} format="DD/MM/YYYY" /><Button icon={<DownloadOutlined />} disabled={!data} onClick={() => { if (data) crmApi.exportInsightsCsv(data, comparison.data ?? []); else message.error('Chưa có dữ liệu để xuất') }}>Xuất toàn bộ báo cáo CSV</Button></Space>} />
      <ServiceGate module="CRM" loading={isLoading} error={error}>
        {data && <Tabs items={[
          {
            key: 'overview', label: 'Tổng quan', children: <>
              <Row gutter={[16, 16]}>
                <Col xs={12} lg={6}><Card><Statistic title="Tổng hồ sơ khách hàng" value={data.totalCustomers} /></Card></Col>
                <Col xs={12} lg={6}><Card><Statistic title="Khách mua trong kỳ" value={data.activeInPeriod} /></Card></Col>
                <Col xs={12} lg={6}><Card><Statistic title="Hồ sơ mới trong kỳ" value={data.newInPeriod} /></Card></Col>
                <Col xs={12} lg={6}><Card><Statistic title="Chưa mua trong ít nhất 90 ngày" value={data.churnRisk} valueStyle={{ color: '#cf1322' }} /></Card></Col>
              </Row>
              <Card title="Giá trị và mức độ gắn bó của khách hàng · toàn thời gian" style={{ marginTop: 16 }}>
                <Table size="small" rowKey="id" pagination={{ pageSize: 10 }} dataSource={data.customerValue}
                  columns={[
                    { title: 'Khách', render: (_, c) => c.fullName || c.phone },
                    { title: 'Tổng chi tiêu', dataIndex: 'totalSpent', render: money },
                    { title: 'Số đơn', dataIndex: 'orderCount' },
                    { title: 'TB / đơn', dataIndex: 'averageOrderValue', render: money },
                    { title: 'Điểm', dataIndex: 'loyaltyPoints' },
                    { title: 'Mua gần nhất', dataIndex: 'lastOrderAt', render: (v) => v ? dateTime(v) : 'Chưa mua' },
                    { title: 'Ngày chưa mua', dataIndex: 'daysSinceLastOrder', render: (v) => v ?? '—' },
                  ]} />
              </Card>
            </>,
          },
          {
            key: 'behavior', label: 'Hành vi mua', children: <Row gutter={[16, 16]}>
              <Col xs={24} xl={8}><Card title="Khách chi tiêu cao"><Table size="small" rowKey="id" pagination={false} dataSource={data.topSpenders}
                columns={[{ title: 'Khách', render: (_, c) => c.fullName || c.phone }, { title: 'Đơn', dataIndex: 'orderCount' }, { title: 'Chi tiêu', dataIndex: 'totalSpent', render: money }]} /></Card></Col>
              <Col xs={24} xl={8}><Card title="Khách mua thường xuyên"><Table size="small" rowKey="id" pagination={false} dataSource={data.frequentBuyers}
                columns={[{ title: 'Khách', render: (_, c) => c.fullName || c.phone }, { title: 'Đơn', dataIndex: 'orderCount' }, { title: 'Chi tiêu', dataIndex: 'totalSpent', render: money }]} /></Card></Col>
              <Col xs={24} xl={8}><Card title="Không mua trong 90 ngày hoặc chưa từng mua · tối đa 50 khách"><Table size="small" rowKey="id" pagination={false} dataSource={data.atRisk}
                columns={[{ title: 'Khách', render: (_, c) => c.fullName || c.phone }, { title: 'Mua gần nhất', dataIndex: 'lastOrderAt', render: (v) => v ? date(v) : 'Chưa mua' }, { title: 'Chi tiêu', dataIndex: 'totalSpent', render: money }]} /></Card></Col>
            </Row>,
          },
          {
            key: 'feedback', label: 'Phản hồi & khiếu nại', children: <Row gutter={[16, 16]}>
              <Col xs={24}><Card title="Xu hướng phản hồi theo tháng"><Column height={280} data={feedbackTrendData} xField="period" yField="value" colorField="type" group /></Card></Col>
              <Col xs={24} lg={12}><Card title="Tổng hợp phản hồi trong kỳ"><Table size="small" rowKey={(r) => `${r.issueType}-${r.category}-${r.sentiment}-${r.status}`} pagination={{ pageSize: 8 }} dataSource={data.feedbackSummary}
                columns={[{ title: 'Loại vấn đề', dataIndex: 'issueType', render: (v) => crmFeedbackLabel('issueType', v) }, { title: 'Phân loại', dataIndex: 'category', render: (v) => crmFeedbackLabel('category', v) }, { title: 'Cảm xúc', dataIndex: 'sentiment', render: (v) => crmFeedbackLabel('sentiment', v) }, { title: 'Trạng thái', dataIndex: 'status', render: (v) => crmFeedbackLabel('status', v) }, { title: 'Số phản hồi', dataIndex: 'feedbackCount' }, { title: 'Số khách', dataIndex: 'customerCount' }]} /></Card></Col>
              <Col xs={24} lg={12}><Card title="Chủ đề khiếu nại lặp lại trong kỳ"><Table size="small" rowKey="topic" pagination={{ pageSize: 8 }} dataSource={data.repeatedComplaints}
                columns={[{ title: 'Chủ đề', dataIndex: 'topic', render: (v) => v || 'Chưa phân loại' }, { title: 'Số khiếu nại', dataIndex: 'complaintCount' }, { title: 'Số khách', dataIndex: 'customerCount' }]} /></Card></Col>
            </Row>,
          },
          { key: 'groups', label: 'So sánh nhóm', children: comparisonCard },
          {
            key: 'charts', label: 'Biểu đồ', children: <Row gutter={[16, 16]}>
              <Col xs={24} lg={14}><Card title="Tăng trưởng và hành vi mua theo tháng"><Column height={300} data={growthData} xField="month" yField="value" colorField="type" group /></Card></Col>
              {/* <Col xs={24} lg={10}><Card title="Xu hướng doanh thu theo tháng">
                <Column height={300} data={data.salesTrends.map((s) => ({ month: s.month, revenue: s.revenue }))} xField="month" yField="revenue" />
                <Table size="small" rowKey="month" dataSource={data.salesTrends} pagination={false} columns={[{ title: 'Tháng', dataIndex: 'month', render: date }, { title: 'Doanh thu', dataIndex: 'revenue', render: money }, { title: 'Đơn', dataIndex: 'totalOrders' }, { title: 'Khách', dataIndex: 'activeCustomers' }]} />
              </Card></Col> */}
              <Col xs={24} lg={12}><Card title="Cà phê được yêu thích"><Bar height={260} data={data.favoriteCoffees} xField="name" yField="customers" /></Card></Col>
              <Col xs={24} lg={12}><Card title="Danh mục được yêu thích"><Bar height={260} data={data.favoriteCategories} xField="name" yField="customers" /></Card></Col>
            </Row>,
          },
          {
            key: 'advanced', label: 'Phân tích nâng cao', children: <Space direction="vertical" size={16} style={{ width: '100%' }}>
              <Card title="Phân nhóm RFM" extra={<Typography.Text type="secondary">Dựa trên đơn hoàn thành trong khoảng thời gian đã chọn</Typography.Text>}>
                <Table size="small" rowKey="customerId" loading={rfm.isLoading} dataSource={rfm.data ?? []} pagination={{ pageSize: 10 }} scroll={{ x: 850 }}
                  columns={[
                    { title: 'Khách hàng', render: (_, r) => <>{r.fullName || 'Chưa có tên'}<br /><Typography.Text type="secondary">#{r.customerId} · {r.phone}</Typography.Text></> },
                    { title: 'Ngày từ lần mua gần nhất', dataIndex: 'recencyDays', render: (v) => `${v} ngày` },
                    { title: 'Số đơn', dataIndex: 'frequency' },
                    { title: 'Chi tiêu', dataIndex: 'monetary', render: money },
                    { title: 'Điểm R/F/M', render: (_, r) => `${r.rScore}/${r.fScore}/${r.mScore}` },
                    { title: 'Nhóm gợi ý', dataIndex: 'segment' },
                  ]} />
              </Card>
              <Row gutter={[16, 16]}>
                <Col xs={24} lg={12}><Card title="Ngày mua cao điểm"><Table size="small" rowKey="dayOfWeek" loading={peaks.isLoading} dataSource={peaks.data?.days ?? []} pagination={false}
                  columns={[{ title: 'Ngày', dataIndex: 'dayOfWeek', render: (v) => ['','Thứ Hai','Thứ Ba','Thứ Tư','Thứ Năm','Thứ Sáu','Thứ Bảy','Chủ Nhật'][v] ?? v }, { title: 'Đơn thành công', dataIndex: 'orders' }, { title: 'Khách mua', dataIndex: 'customers' }, { title: 'Doanh thu', dataIndex: 'revenue', render: money }]} /></Card></Col>
                <Col xs={24} lg={12}><Card title="Giờ mua cao điểm"><Table size="small" rowKey="hour" loading={peaks.isLoading} dataSource={peaks.data?.hours ?? []} pagination={false}
                  columns={[{ title: 'Khung giờ', dataIndex: 'hour', render: (v) => `${String(v).padStart(2, '0')}:00–${String((v + 1) % 24).padStart(2, '0')}:00` }, { title: 'Đơn thành công', dataIndex: 'orders' }, { title: 'Khách mua', dataIndex: 'customers' }, { title: 'Doanh thu', dataIndex: 'revenue', render: money }]} /></Card></Col>
              </Row>
              <Card title="Khách quay lại theo tháng bắt đầu mua" extra={<Typography.Text type="secondary">Tháng 0 là tháng mua đầu; các tháng sau cho biết tỷ lệ quay lại</Typography.Text>}>
                <Table size="small" rowKey={(r) => `${r.cohortMonth}-${r.monthNumber}`} loading={cohorts.isLoading} dataSource={cohorts.data ?? []} pagination={{ pageSize: 12 }} scroll={{ x: 700 }}
                  columns={[{ title: 'Tháng bắt đầu', dataIndex: 'cohortMonth', render: (v) => dayjs(v).format('MM/YYYY') }, { title: 'Tháng kể từ lần mua đầu', dataIndex: 'monthNumber', render: (v) => v === 0 ? 'Tháng 0 (mua đầu)' : `Tháng ${v}` }, { title: 'Quy mô nhóm', dataIndex: 'cohortSize' }, { title: 'Khách mua trong tháng', dataIndex: 'returningCustomers' }, { title: 'Tỷ lệ quay lại', dataIndex: 'retentionPercent', render: (v) => `${Number(v).toFixed(1)}%` }]} />
              </Card>
              <Card title="Hiệu quả chăm sóc theo nhân viên"><Table size="small" rowKey="staffId" loading={staffCare.isLoading} dataSource={staffCare.data ?? []} pagination={{ pageSize: 10 }}
                columns={[{ title: 'Nhân viên', dataIndex: 'staffName' }, { title: 'Chức vụ', dataIndex: 'position' }, { title: 'Lịch chăm sóc', dataIndex: 'assignedInteractions' }, { title: 'Đã kết thúc', dataIndex: 'completedInteractions' }, { title: 'Đang mở', dataIndex: 'openInteractions' }, { title: 'Quá hạn', dataIndex: 'overdueInteractions' }, { title: 'Khách đã chăm sóc', dataIndex: 'customersTouched' }]} /></Card>
              <Card title="Ước tính chi tiêu 12 tháng tới"><Typography.Paragraph type="secondary">Ước tính được tính từ tổng chi tiêu đơn hoàn thành chia cho số tháng khách đã có hồ sơ, nhân với 12. Đây là dự báo tuyến tính theo lịch sử, không phải cam kết doanh thu.</Typography.Paragraph>
                <Table size="small" rowKey="customerId" loading={clv.isLoading} dataSource={clv.data ?? []} pagination={{ pageSize: 10 }} scroll={{ x: 800 }}
                  columns={[{ title: 'Khách hàng', render: (_, r) => <>{r.fullName || 'Chưa có tên'}<br /><Typography.Text type="secondary">#{r.customerId} · {r.phone}</Typography.Text></> }, { title: 'Tổng chi tiêu', dataIndex: 'totalSpend', render: money }, { title: 'Số đơn', dataIndex: 'totalOrders' }, { title: 'Thời gian có hồ sơ', dataIndex: 'tenureMonths', render: (v) => `${v} tháng` }, { title: 'Chi tiêu TB/tháng', dataIndex: 'averageMonthlySpend', render: money }, { title: 'Ước tính 12 tháng', dataIndex: 'projectedNext12Months', render: money }]} />
              </Card>
            </Space>,
          },
        ]} />}
      </ServiceGate>
    </>
  )
}
