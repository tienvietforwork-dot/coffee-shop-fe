import { App, Alert, Button, Card, Form, InputNumber, Popconfirm, Space, Statistic, Switch, Table, Tag, Typography } from 'antd'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import dayjs from 'dayjs'
import { crmApi } from '@/api/crm'
import { ServiceGate } from '../../components/ServiceGate'

type RetentionPolicy = { enabled: boolean; retentionDays: number; updatedAt?: string; updatedBy?: string }

export function CustomerRetentionPage() {
  const { message } = App.useApp()
  const qc = useQueryClient()
  const [form] = Form.useForm()
  const policy = useQuery({ queryKey: ['crm-retention-policy'], queryFn: crmApi.retentionPolicy })
  const preview = useQuery({ queryKey: ['crm-retention-preview'], queryFn: crmApi.retentionPreview })
  const runs = useQuery({ queryKey: ['crm-retention-runs'], queryFn: crmApi.retentionRuns })
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['crm-retention-policy'] })
    qc.invalidateQueries({ queryKey: ['crm-retention-preview'] })
    qc.invalidateQueries({ queryKey: ['crm-retention-runs'] })
  }
  const save = useMutation({
    mutationFn: crmApi.saveRetentionPolicy,
    onSuccess: () => { message.success('Đã lưu chính sách lưu trữ'); refresh() },
    onError: (e: any) => message.error(e?.response?.data?.message ?? 'Không lưu được chính sách'),
  })
  const run = useMutation({
    mutationFn: crmApi.runRetention,
    onSuccess: (result: any) => {
      message.success(`Đã ẩn danh ${result.anonymizedCustomers ?? 0} hồ sơ`)
      refresh()
    },
    onError: (e: any) => message.error(e?.response?.data?.message ?? 'Không chạy được tác vụ ẩn danh'),
  })

  const columns = [
    { title: 'Thời điểm', dataIndex: 'executedAt', render: (v: string) => v ? dayjs(v).format('DD/MM/YYYY HH:mm') : '—' },
    { title: 'Cách chạy', dataIndex: 'triggerType', render: (v: string) => v === 'AUTO' ? 'Tự động theo thời hạn' : v === 'RIGHTS' ? 'Theo yêu cầu xóa dữ liệu' : 'Quản lý chạy thủ công' },
    { title: 'Thời hạn', dataIndex: 'retentionDays', render: (v: number, row: any) => row.triggerType === 'RIGHTS' ? 'Ẩn danh ngay' : `${v} ngày` },
    { title: 'Hồ sơ đã ẩn danh', dataIndex: 'anonymizedCustomers' },
    { title: 'Địa chỉ đã xử lý', dataIndex: 'anonymizedAddresses' },
    { title: 'Tài khoản đã vô hiệu hóa', dataIndex: 'anonymizedAccounts' },
    { title: 'Người thực hiện', dataIndex: 'executedBy' },
  ]

  return <ServiceGate module="CRM" loading={policy.isLoading} error={policy.error}>
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Card title="Chính sách lưu trữ hồ sơ CRM" extra={<Tag color={policy.data?.enabled ? 'green' : 'default'}>{policy.data?.enabled ? 'Đang bật' : 'Đang tắt'}</Tag>}>
        <Alert type="warning" showIcon style={{ marginBottom: 16 }}
          message="Chỉ xử lý hồ sơ đã xóa mềm, có ngày xóa rõ ràng, đã quá thời hạn và không còn tài khoản khách hàng đang hoạt động."
          description="Hồ sơ, địa chỉ và tài khoản đăng nhập cũ sẽ được ẩn danh/vô hiệu hóa. Mã hồ sơ và liên kết đơn hàng được giữ để không làm hỏng hóa đơn, đơn hàng và báo cáo. Hồ sơ cũ không có ngày xóa sẽ được bỏ qua." />
        <Form form={form} layout="inline" initialValues={policy.data} key={JSON.stringify(policy.data)} onFinish={(v) => save.mutate(v)}>
          <Form.Item name="enabled" label="Tự động chạy hằng ngày" valuePropName="checked">
            <Switch checkedChildren="Bật" unCheckedChildren="Tắt" />
          </Form.Item>
          <Form.Item name="retentionDays" label="Thời hạn sau khi xóa hồ sơ" rules={[{ required: true, message: 'Nhập số ngày' }]}>
            <InputNumber min={30} max={3650} addonAfter="ngày" />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={save.isPending}>Lưu chính sách</Button>
        </Form>
        <Typography.Paragraph type="secondary" style={{ marginTop: 12, marginBottom: 0 }}>
          Tác vụ tự động chạy lúc 03:00 mỗi ngày. Có thể xem số lượng đủ điều kiện và chạy thủ công sau khi bật chính sách.
        </Typography.Paragraph>
      </Card>

      <Card title="Xem trước và chạy thủ công" extra={<Button onClick={() => { preview.refetch(); runs.refetch() }}>Tải lại</Button>}>
        <Space direction="vertical" style={{ width: '100%' }}>
          <Statistic title="Hồ sơ hiện đủ điều kiện" value={preview.data?.eligibleCustomers ?? 0} />
          <Typography.Text type="secondary">{preview.data?.scope}</Typography.Text>
          {preview.data && <Typography.Text type="secondary">
            Đã xóa mềm: {preview.data.softDeletedCustomers ?? 0} · Thiếu ngày xóa: {preview.data.missingDeletionDate ?? 0} · Chưa đủ thời hạn: {preview.data.waitingForRetention ?? 0} · Còn tài khoản hoạt động: {preview.data.activeLoginAccounts ?? 0} · Đã ẩn danh: {preview.data.alreadyAnonymized ?? 0}
          </Typography.Text>}
          <Popconfirm title="Chạy ẩn danh các hồ sơ đủ điều kiện?" description="Thông tin nhận diện sẽ bị xóa và không thể khôi phục."
            okText="Chạy ẩn danh" cancelText="Hủy" disabled={!policy.data?.enabled} onConfirm={() => run.mutate()}>
            <Button danger disabled={!policy.data?.enabled} loading={run.isPending}>Chạy ẩn danh ngay</Button>
          </Popconfirm>
        </Space>
      </Card>

      <Card title="Lịch sử chạy gần đây">
        <Table rowKey="id" size="small" loading={runs.isLoading} dataSource={runs.data ?? []} columns={columns} scroll={{ x: 900 }} pagination={{ pageSize: 10 }} />
      </Card>
    </Space>
  </ServiceGate>
}
