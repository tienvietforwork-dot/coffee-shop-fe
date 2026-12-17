import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Form, Input, InputNumber, Modal, Popconfirm, Select, Space, Switch, Table, Tag, Tooltip } from 'antd'
import { ImportOutlined, PlusOutlined, SearchOutlined, SettingOutlined } from '@ant-design/icons'
import { coreApi, type MaterialPayload } from '@/api/core'
import type { Material } from '@/api/types'
import { num } from '@/lib/format'
import { P, usePerm } from '@/lib/perm'
import { PageHeader } from '../components/PageHeader'
import { useAction } from '../components/useCrud'
import { UsedInCell } from '../components/UsedInCell'
import { BatchTable, ExpiryTag, PackagesModal, ReceiptModal, UnitsModal } from '../components/MaterialStock'

/** món dùng nguyên liệu này còn pha được ít hơn số ly này → tô vàng */
const LOW_CUPS = 10

const hasWarning = (m: Material) => m.expiredBatches + m.expiringBatches > 0

/**
 * Nguyên liệu: đơn vị tính dùng chung, quy cách đóng gói, các lô nhập kho (quy cách × số gói, một hạn sử dụng chung).
 * Bắt đầu pha đơn thì trừ lô đang tiêu hao trước; lô sắp hết hạn cảnh báo theo số ngày riêng của từng nguyên liệu.
 */
export function MaterialsPage() {
  const canEdit = usePerm().can(P.MATERIALS_EDIT)
  const { data = [], isLoading } = useQuery({ queryKey: ['materials'], queryFn: coreApi.materials })
  const units = useQuery({ queryKey: ['units'], queryFn: coreApi.units })
  const [search, setSearch] = useState('')
  const [onlyWarning, setOnlyWarning] = useState(false)
  const q = search.trim().toLowerCase()
  const rows = data.filter((m) => (!q || m.name.toLowerCase().includes(q)) && (!onlyWarning || hasWarning(m)))
  const expired = data.reduce((s, m) => s + m.expiredBatches, 0)
  const expiring = data.reduce((s, m) => s + m.expiringBatches, 0)

  const [edit, setEdit] = useState<Partial<Material> | null>(null)
  const [packagesOf, setPackagesOf] = useState<number | null>(null)
  const [receipt, setReceipt] = useState<{ materialId?: number } | null>(null)
  const [unitsOpen, setUnitsOpen] = useState(false)
  const refresh = [['materials'], ['recipes'], ['coffees'], ['units']]
  const save = useAction((v: MaterialPayload & { id?: number }) => (v.id ? coreApi.updateMaterial(v.id, v) : coreApi.createMaterial(v)), refresh)
  const del = useAction(coreApi.deleteMaterial, refresh, 'Đã xóa')
  const unitLocked = !!edit?.id && !!(edit.packages?.length || edit.batches?.length)

  return (
    <>
      <PageHeader title="Nguyên liệu" subtitle="Nhập kho theo lô; bắt đầu pha đơn thì trừ lô đang tiêu hao trước, món thiếu nguyên liệu tự chuyển Hết món"
        extra={(
          <Space wrap>
            <Button icon={<SettingOutlined />} onClick={() => setUnitsOpen(true)}>Đơn vị tính</Button>
            {canEdit && <Button icon={<ImportOutlined />} onClick={() => setReceipt({})}>Nhập kho</Button>}
            {canEdit && <Button type="primary" icon={<PlusOutlined />} onClick={() => setEdit({})}>Thêm nguyên liệu</Button>}
          </Space>
        )} />

      {expired + expiring > 0 && (
        <Alert type={expired > 0 ? 'error' : 'warning'} showIcon style={{ marginBottom: 12 }}
          message={[expired > 0 && `${expired} lô đã quá hạn`, expiring > 0 && `${expiring} lô sắp hết hạn`].filter(Boolean).join(' · ')}
          description="Mở dòng nguyên liệu để chọn lô tiêu hao trước hoặc xuất hủy lô quá hạn." />
      )}
      <Space wrap style={{ marginBottom: 12 }}>
        <Input allowClear prefix={<SearchOutlined />} placeholder="Tìm nguyên liệu" style={{ width: 320 }}
          value={search} onChange={(e) => setSearch(e.target.value)} />
        <Space size={6}><Switch checked={onlyWarning} onChange={setOnlyWarning} />Chỉ nguyên liệu có lô sắp hết hạn / quá hạn</Space>
      </Space>

      <Table rowKey="id" loading={isLoading} dataSource={rows} pagination={{ pageSize: 20, hideOnSinglePage: true }}
        expandable={{ expandedRowRender: (m) => <BatchTable material={m} canEdit={canEdit} /> }}
        columns={[
          { title: 'Tên', dataIndex: 'name', sorter: (a, b) => a.name.localeCompare(b.name) },
          { title: 'Giá vốn / đơn vị', width: 170, align: 'right', render: (_, m) => m.unitCost == null ? <Tag>Chưa nhập</Tag> : <>{num(m.unitCost)}đ / {m.unit}</> },
          {
            title: 'Số lượng', width: 190, align: 'right', sorter: (a, b) => a.quantity - b.quantity,
            render: (_, m) => (
              <Space size={6}>
                <b>{num(m.quantity)}</b><span className="a-muted">{m.unit}</span>
                {m.cupsLeft != null && (m.cupsLeft === 0
                  ? <Tag color="red">Hết</Tag>
                  : m.cupsLeft < LOW_CUPS && <Tooltip title="Món dùng nguyên liệu này còn pha được ít ly"><Tag color="gold">~{m.cupsLeft} ly</Tag></Tooltip>)}
              </Space>
            ),
          },
          {
            title: 'Lô', width: 210, sorter: (a, b) => Number(hasWarning(b)) - Number(hasWarning(a)),
            // các lô đã sắp hạn gần nhất trước → lô đầu là lô hạn gần nhất
            render: (_, m) => (m.batches.length
              ? <Space size={4}><span>{m.batches.length} lô</span><ExpiryTag batch={m.batches[0]} /></Space>
              : <span className="a-muted small">Chưa có lô</span>),
          },
          { title: 'Cảnh báo trước', width: 120, align: 'right', render: (_, m) => `${m.expiryWarningDays} ngày` },
          { title: 'Dùng trong', render: (_, m) => <UsedInCell material={m} /> },
          {
            title: '', width: 290, render: (_, m) => canEdit && (
              <Space size={4} wrap>
                <Button size="small" onClick={() => setEdit(m)}>Sửa</Button>
                <Button size="small" onClick={() => setPackagesOf(m.id)}>Quy cách ({m.packages.length})</Button>
                <Button size="small" onClick={() => setReceipt({ materialId: m.id })}>Nhập kho</Button>
                <Popconfirm title="Xóa nguyên liệu?" onConfirm={() => del.mutate(m.id)}><Button size="small" danger>Xóa</Button></Popconfirm>
              </Space>
            ),
          },
        ]} />

      <Modal open={!!edit} title={edit?.id ? 'Sửa nguyên liệu' : 'Thêm nguyên liệu'} footer={null} onCancel={() => setEdit(null)} destroyOnHidden>
        <Form layout="vertical" initialValues={{ name: edit?.name, unit: edit?.unit, expiryWarningDays: edit?.expiryWarningDays ?? 7, unitCost: edit?.unitCost }}
          onFinish={(v: MaterialPayload) => save.mutate({ ...v, id: edit?.id }, { onSuccess: () => setEdit(null) })}>
          <Form.Item name="name" label="Tên" rules={[{ required: true }]}><Input maxLength={100} /></Form.Item>
          <Form.Item name="unit" label="Đơn vị tính" rules={[{ required: true }]}
            extra={unitLocked ? 'Đã có quy cách / lô nên không đổi được đơn vị' : 'Danh mục dùng chung — thêm ở nút “Đơn vị tính”'}>
            <Select showSearch loading={units.isLoading} disabled={unitLocked}
              options={(units.data ?? []).map((u) => ({ value: u.name, label: u.name }))} />
          </Form.Item>
          <Form.Item name="expiryWarningDays" label="Cảnh báo sắp hết hạn trước" rules={[{ required: true }]}
            extra="Lô còn hạn ít hơn hoặc bằng số ngày này sẽ được cảnh báo">
            <InputNumber min={0} max={365} precision={0} style={{ width: '100%' }} addonAfter="ngày" />
          </Form.Item>
          <Form.Item name="unitCost" label="Giá vốn cho mỗi đơn vị" extra="Dùng tính lợi nhuận gộp combo; nhập đồng trên mỗi g, ml, quả, gói...">
            <InputNumber min={0} precision={2} step={100} addonAfter="đ" style={{ width: '100%' }} />
          </Form.Item>
          <Button type="primary" htmlType="submit" block loading={save.isPending}>Lưu</Button>
        </Form>
      </Modal>
      <PackagesModal material={data.find((m) => m.id === packagesOf) ?? null} onClose={() => setPackagesOf(null)} />
      <ReceiptModal open={!!receipt} materials={data} initialMaterialId={receipt?.materialId} onClose={() => setReceipt(null)} />
      <UnitsModal open={unitsOpen} canEdit={canEdit} onClose={() => setUnitsOpen(false)} />
    </>
  )
}
