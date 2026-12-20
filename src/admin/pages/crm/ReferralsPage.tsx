import { useState } from 'react'
import { App, Button, Card, Col, Form, Input, InputNumber, Popconfirm, Row, Space, Statistic, Switch, Table, Tabs, Tag, Typography } from 'antd'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import dayjs from 'dayjs'
import { crmApi } from '@/api/crm'
import { errorMessage } from '@/api/client'

const STATUS: Record<string, { label: string; color: string }> = {
  PENDING: { label: 'Chờ xác minh', color: 'orange' }, REWARDED: { label: 'Đã trao điểm', color: 'green' }, REJECTED: { label: 'Không đủ điều kiện', color: 'default' },
}

export function ReferralsPage() {
  const { message } = App.useApp()
  const qc = useQueryClient()
  const [form] = Form.useForm()
  const [activeTab, setActiveTab] = useState('program')
  const program = useQuery({ queryKey: ['crm-referral-program'], queryFn: crmApi.referralProgram, retry: false })
  const referrals = useQuery({ queryKey: ['crm-referrals'], queryFn: crmApi.referrals, retry: false })
  const report = useQuery({ queryKey: ['crm-referral-report'], queryFn: crmApi.referralReport, retry: false })
  const saveProgram = useMutation({
    mutationFn: crmApi.saveReferralProgram,
    onSuccess: () => { message.success('Đã lưu chương trình giới thiệu'); qc.invalidateQueries({ queryKey: ['crm-referral-program'] }) },
    onError: (error) => message.error(errorMessage(error)),
  })
  const review = useMutation({
    mutationFn: ({ id, approve }: { id: number; approve: boolean }) => crmApi.reviewReferral(id, approve),
    onSuccess: (_data, variables) => { message.success(variables.approve ? 'Đã xác nhận và trao điểm' : 'Đã từ chối lượt giới thiệu'); qc.invalidateQueries({ queryKey: ['crm-referrals'] }); qc.invalidateQueries({ queryKey: ['crm-referral-report'] }) },
    onError: (error) => message.error(errorMessage(error)),
  })

  const referralColumns = [
    { title: 'Người giới thiệu', key: 'referrer', render: (_: unknown, row: any) => <><b>{row.referrerName || 'Chưa có tên'}</b><div className="a-muted">ID #{row.referrerCustomerId} · {row.referrerPhone}</div></> },
    { title: 'Khách được giới thiệu', key: 'referred', render: (_: unknown, row: any) => <><b>{row.referredName || 'Chưa có tên'}</b><div className="a-muted">ID #{row.referredCustomerId} · {row.referredPhone}</div></> },
    { title: 'Mã', dataIndex: 'code', key: 'code' },
    { title: 'Đơn hoàn tất', dataIndex: 'hasCompletedOrder', key: 'completed', render: (value: boolean) => value ? <Tag color="green">Có</Tag> : <Tag>Chưa có</Tag> },
    { title: 'Trạng thái', dataIndex: 'status', key: 'status', render: (value: string) => <Tag color={STATUS[value]?.color}>{STATUS[value]?.label ?? value}</Tag> },
    { title: 'Điểm thưởng', key: 'points', render: (_: unknown, row: any) => row.status === 'REWARDED' ? `${row.referrerRewardPoints} + ${row.referredRewardPoints}` : '—' },
    { title: 'Ngày nhập mã', dataIndex: 'createdAt', key: 'createdAt', render: (value: string) => value ? dayjs(value).format('DD/MM/YYYY HH:mm') : '—' },
    { title: 'Thao tác', key: 'action', render: (_: unknown, row: any) => row.status === 'PENDING' ? <Space>
      <Popconfirm title="Xác nhận khách đã mua thành công và trao điểm cho cả hai?" description="Hệ thống sẽ kiểm tra đơn hoàn tất rồi cộng điểm và ghi lịch sử tích điểm." onConfirm={() => review.mutate({ id: row.id, approve: true })}>
        <Button size="small" type="primary" disabled={!row.hasCompletedOrder} loading={review.isPending}>Xác nhận & trao điểm</Button>
      </Popconfirm>
      <Popconfirm title="Từ chối lượt giới thiệu này?" onConfirm={() => review.mutate({ id: row.id, approve: false })}>
        <Button size="small" danger loading={review.isPending}>Từ chối</Button>
      </Popconfirm>
    </Space> : row.resolutionNote || '—' },
  ]

  return <div className="a-page">
    <div className="a-page-heading"><div><Typography.Title level={3}>Giới thiệu khách hàng</Typography.Title><Typography.Paragraph type="secondary">Thiết lập điểm thưởng, xác nhận lượt giới thiệu và xem báo cáo.</Typography.Paragraph></div></div>
    <Tabs activeKey={activeTab} onChange={setActiveTab} items={[
      { key: 'program', label: 'Chương trình & lượt giới thiệu', children: <Space direction="vertical" size="large" style={{ display: 'flex' }}>
        <Card title="Cấu hình chương trình" loading={program.isLoading}>
          {program.data && <Form form={form} layout="inline" initialValues={program.data} onFinish={(values) => saveProgram.mutate(values)} key={`${program.data.active}-${program.data.referrerRewardPoints}-${program.data.referredRewardPoints}-${program.data.name}`}>
            <Form.Item name="name" label="Tên chương trình" rules={[{ required: true, max: 120 }]}><Input maxLength={120} style={{ width: 230 }} /></Form.Item>
            <Form.Item name="referrerRewardPoints" label="Điểm cho người giới thiệu" rules={[{ required: true }]}><InputNumber min={0} max={100000} /></Form.Item>
            <Form.Item name="referredRewardPoints" label="Điểm cho khách mới" rules={[{ required: true }]}><InputNumber min={0} max={100000} /></Form.Item>
            <Form.Item name="active" label="Đang hoạt động" valuePropName="checked"><Switch /></Form.Item>
            <Form.Item><Button type="primary" htmlType="submit" loading={saveProgram.isPending}>Lưu cấu hình</Button></Form.Item>
          </Form>}
          <Typography.Paragraph type="secondary" style={{ marginTop: 16, marginBottom: 0 }}>Khách mới nhập mã trước đơn hoàn tất đầu tiên. Quản lý chỉ xác nhận thưởng khi đã có đơn hoàn tất; điểm được cộng vào cả hai hồ sơ và ghi lịch sử.</Typography.Paragraph>
        </Card>
        <Card title="Lượt giới thiệu" extra={<Button onClick={() => { referrals.refetch(); report.refetch() }}>Tải lại</Button>}>
          <Table rowKey="id" dataSource={referrals.data ?? []} columns={referralColumns} loading={referrals.isLoading} scroll={{ x: 1100 }} pagination={{ pageSize: 10, showSizeChanger: false }} locale={{ emptyText: 'Chưa có lượt giới thiệu nào' }} />
        </Card>
      </Space> },
      { key: 'report', label: 'Báo cáo hiệu quả', children: <Space direction="vertical" size="large" style={{ display: 'flex' }}>
        <Row gutter={[16, 16]}>
          {[['Tổng lượt', report.data?.summary?.totalReferrals ?? 0], ['Chờ xác minh', report.data?.summary?.pendingReferrals ?? 0], ['Đã trao thưởng', report.data?.summary?.rewardedReferrals ?? 0], ['Tổng điểm đã trao', report.data?.summary?.totalRewardPoints ?? 0]].map(([title, value]) => <Col xs={12} lg={6} key={String(title)}><Card loading={report.isLoading}><Statistic title={title} value={Number(value)} /></Card></Col>)}
        </Row>
        <Card title="Khách giới thiệu nhiều nhất" loading={report.isLoading}>
          <Table rowKey="customerId" dataSource={report.data?.topReferrers ?? []} pagination={false} columns={[
            { title: 'Khách hàng', key: 'customer', render: (_: unknown, row: any) => <><b>{row.customerName || 'Chưa có tên'}</b><div className="a-muted">ID #{row.customerId} · {row.phone}</div></> },
            { title: 'Đã giới thiệu', dataIndex: 'referralCount' }, { title: 'Đủ điều kiện', dataIndex: 'rewardedCount' }, { title: 'Điểm đã nhận', dataIndex: 'rewardPoints' },
          ]} locale={{ emptyText: 'Chưa có dữ liệu giới thiệu' }} />
        </Card>
      </Space> },
    ]} />
  </div>
}
