import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Alert, Card, Progress, Select, Space, Table, Tag } from 'antd'
import crmClient from '@/api/crmClient'
import { date } from '@/lib/format'
import { PageHeader } from '../../components/PageHeader'
import { ServiceGate } from '../../components/ServiceGate'

type QualityField = 'ALL' | 'EMAIL' | 'DATE_OF_BIRTH' | 'GENDER'
type QualityItem = {
  id: number
  fullName?: string
  phone: string
  email?: string
  dateOfBirth?: string
  gender?: string
  qualityScore: number
  issues: string[]
}
type QualityPage = { content: QualityItem[]; totalElements: number; page: number; size: number }

const fieldLabels: Record<QualityField, string> = {
  ALL: 'Tất cả thông tin cần rà soát',
  EMAIL: 'Email thiếu hoặc sai định dạng',
  DATE_OF_BIRTH: 'Ngày sinh thiếu hoặc không hợp lệ',
  GENDER: 'Giới tính thiếu hoặc chưa chuẩn hóa',
}

export function CustomerQualityPage() {
  const [field, setField] = useState<QualityField>('ALL')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(20)
  const { data, isLoading, error } = useQuery({
    queryKey: ['crm-customer-quality', field, page, size],
    queryFn: async () => (await crmClient.get<QualityPage>('/customers/quality', {
      params: { field, page: page - 1, size },
    })).data,
    retry: false,
  })

  return <>
    <PageHeader title="Chất lượng hồ sơ khách hàng" subtitle="Tìm hồ sơ thiếu hoặc cần chuẩn hóa thông tin liên hệ và nhận diện"
      extra={<Select value={field} style={{ width: 280 }} options={Object.entries(fieldLabels).map(([value, label]) => ({ value, label }))}
        onChange={(value: QualityField) => { setField(value); setPage(1) }} />} />
    <ServiceGate module="CRM" loading={isLoading} error={error}>
      <Card size="small" style={{ marginBottom: 16 }}>
        Hiện có <b>{data?.totalElements ?? 0}</b> hồ sơ cần rà soát theo bộ lọc đang chọn.
      </Card>
      <Alert type="info" showIcon style={{ marginBottom: 16 }}
        message="Email, ngày sinh và giới tính là thông tin bổ sung. Danh sách này giúp quản lý tìm hồ sơ cần cập nhật; không tự sửa dữ liệu khách hàng." />
      <Table<QualityItem> rowKey="id" dataSource={data?.content ?? []} pagination={{
        current: page, pageSize: size, total: data?.totalElements ?? 0, showSizeChanger: true,
        onChange: (nextPage, nextSize) => { setPage(nextPage); setSize(nextSize) },
      }} columns={[
        { title: 'Khách hàng', render: (_, item) => <><b>{item.fullName || 'Chưa có tên'}</b><div className="a-muted">ID #{item.id} · {item.phone}</div></> },
        { title: 'Email', dataIndex: 'email', render: (value) => value || '—' },
        { title: 'Ngày sinh', dataIndex: 'dateOfBirth', render: (value) => value ? date(value) : '—' },
        { title: 'Giới tính', dataIndex: 'gender', render: (value) => ({ MALE: 'Nam', FEMALE: 'Nữ', OTHER: 'Khác' }[value as string] ?? value ?? '—') },
        { title: 'Độ đầy đủ', dataIndex: 'qualityScore', width: 140, render: (value: number) => <Progress percent={value} size="small" status={value < 50 ? 'exception' : value < 100 ? 'normal' : 'success'} /> },
        { title: 'Cần xử lý', dataIndex: 'issues', render: (issues: string[]) => <Space wrap>{issues.map((issue) => <Tag color="orange" key={issue}>{issue}</Tag>)}</Space> },
      ]} />
    </ServiceGate>
  </>
}
