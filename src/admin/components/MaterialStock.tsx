import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import dayjs, { type Dayjs } from 'dayjs'
import {
  Button, DatePicker, Form, Input, InputNumber, Modal, Popconfirm, Select, Space, Table, Tag, Tooltip, Typography,
} from 'antd'
import { DeleteOutlined, HistoryOutlined, MinusCircleOutlined, PlusOutlined } from '@ant-design/icons'
import { coreApi, type MaterialPackagePayload } from '@/api/core'
import type { Material, MaterialBatch, MaterialPackage, Unit } from '@/api/types'
import { date, dateTime, num } from '@/lib/format'
import { useAction } from './useCrud'

const REFRESH = [['materials'], ['recipes'], ['coffees'], ['units']]

/** Hạn sử dụng của lô: quá hạn đỏ, sắp hết hạn vàng (theo số ngày cảnh báo của nguyên liệu). */
export function ExpiryTag({ batch }: { batch: MaterialBatch }) {
  if (!batch.expiryDate) return <Tag>Chưa có hạn</Tag>
  const d = batch.daysLeft ?? 0
  const text = d < 0 ? `Quá hạn ${-d} ngày` : d === 0 ? 'Hết hạn hôm nay' : `Còn ${d} ngày`
  const color = batch.expiryStatus === 'EXPIRED' ? 'red' : batch.expiryStatus === 'EXPIRING' ? 'gold' : 'green'
  return <Tooltip title={`HSD ${date(batch.expiryDate)} · cảnh báo trước ${batch.warningDays} ngày`}><Tag color={color}>{text}</Tag></Tooltip>
}

/** "3 × Hộp 1 lít (1.000 ml)"; lô tồn đầu không có quy cách */
const packageText = (b: MaterialBatch) =>
  b.packageName ? `${num(b.packageCount)} × ${b.packageName} (${num(b.packageSize)} ${b.unit})` : '—'

/** Các lô còn hàng của một nguyên liệu: chọn lô tiêu hao, xuất hủy, xem lịch sử. */
export function BatchTable({ material, canEdit }: { material: Material; canEdit: boolean }) {
  const [dispose, setDispose] = useState<MaterialBatch | null>(null)
  const [history, setHistory] = useState<MaterialBatch | null>(null)
  const choose = useAction((b: MaterialBatch) => coreApi.setConsumingBatch(material.id, b.id), REFRESH, 'Đã chọn lô tiêu hao')
  if (!material.batches.length) return <span className="a-muted">Chưa có lô nào còn hàng — bấm “Nhập kho” để thêm.</span>
  return (
    <>
      <Table rowKey="id" size="small" pagination={false} dataSource={material.batches}
        rowClassName={(b) => (b.consuming ? 'a-row-active' : '')}
        columns={[
          {
            title: 'Lô', render: (_, b) => (
              <Space direction="vertical" size={0}>
                <Space size={4}><b>{b.code}</b>{b.consuming && <Tag color="blue">Đang tiêu hao</Tag>}</Space>
                <span className="a-muted small">{b.receiptCode ? `${b.receiptCode} · ` : ''}nhập {date(b.receivedDate)}</span>
              </Space>
            ),
          },
          { title: 'Quy cách', render: (_, b) => packageText(b) },
          {
            title: 'Còn lại', align: 'right', render: (_, b) => (
              <span><b>{num(b.remaining)}</b><span className="a-muted"> / {num(b.quantity)} {b.unit}</span></span>
            ),
          },
          { title: 'Hạn sử dụng', render: (_, b) => <Space size={4}>{date(b.expiryDate)}<ExpiryTag batch={b} /></Space> },
          {
            title: '', width: 250, render: (_, b) => (
              <Space size={4}>
                {canEdit && !b.consuming && (
                  <Button size="small" loading={choose.isPending} onClick={() => choose.mutate(b)}>Chọn tiêu hao</Button>
                )}
                {canEdit && <Button size="small" danger onClick={() => setDispose(b)}>Xuất hủy</Button>}
                <Tooltip title="Lịch sử lô"><Button size="small" icon={<HistoryOutlined />} onClick={() => setHistory(b)} /></Tooltip>
              </Space>
            ),
          },
        ]} />
      <DisposeModal batch={dispose} onClose={() => setDispose(null)} />
      <MovementsModal batch={history} onClose={() => setHistory(null)} />
    </>
  )
}

function DisposeModal({ batch, onClose }: { batch: MaterialBatch | null; onClose: () => void }) {
  const save = useAction((v: { quantity?: number; reason: string }) => coreApi.disposeBatch(batch!.id, v), REFRESH, 'Đã xuất hủy')
  return (
    <Modal open={!!batch} title={`Xuất hủy lô ${batch?.code ?? ''}`} footer={null} onCancel={onClose} destroyOnHidden>
      {batch && (
        <Form layout="vertical" initialValues={{ reason: batch.expiryStatus === 'EXPIRED' ? 'Hết hạn sử dụng' : undefined }}
          onFinish={(v: { quantity?: number; reason: string }) => save.mutate(v, { onSuccess: onClose })}>
          <Typography.Paragraph type="secondary">
            {batch.materialName} · còn {num(batch.remaining)} {batch.unit} · HSD {date(batch.expiryDate)}
          </Typography.Paragraph>
          <Form.Item name="quantity" label={`Số lượng hủy (${batch.unit})`} extra="Để trống = hủy hết phần còn lại">
            <InputNumber min={0.01} max={batch.remaining} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="reason" label="Lý do" rules={[{ required: true }]}><Input maxLength={255} /></Form.Item>
          <Button type="primary" danger htmlType="submit" block loading={save.isPending}>Xuất hủy</Button>
        </Form>
      )}
    </Modal>
  )
}

const MOVE_KIND = { CONSUME: { text: 'Tiêu hao', color: 'blue' }, RESTORE: { text: 'Trả lại (đơn hủy)', color: 'green' }, DISPOSE: { text: 'Xuất hủy', color: 'red' }, WASTE: { text: 'Hao hụt (sự cố)', color: 'orange' } }

function MovementsModal({ batch, onClose }: { batch: MaterialBatch | null; onClose: () => void }) {
  const { data = [], isLoading } = useQuery({
    queryKey: ['batch-movements', batch?.id], queryFn: () => coreApi.batchMovements(batch!.id), enabled: !!batch,
  })
  return (
    <Modal open={!!batch} title={`Lịch sử lô ${batch?.code ?? ''}`} footer={null} onCancel={onClose} width={680} destroyOnHidden>
      <Table rowKey="id" size="small" loading={isLoading} dataSource={data} pagination={{ pageSize: 10, hideOnSinglePage: true }}
        locale={{ emptyText: 'Chưa dùng' }}
        columns={[
          { title: 'Lúc', width: 140, render: (_, m) => dateTime(m.createdAt) },
          { title: 'Loại', render: (_, m) => <Tag color={MOVE_KIND[m.kind].color}>{MOVE_KIND[m.kind].text}</Tag> },
          { title: 'Số lượng', align: 'right', render: (_, m) => `${m.kind === 'RESTORE' ? '+' : '−'}${num(m.quantity)} ${batch?.unit ?? ''}` },
          { title: 'Ghi chú', render: (_, m) => m.note ?? (m.orderId ? `Đơn #${m.orderId}` : '') },
          { title: 'Người', dataIndex: 'createdBy' },
        ]} />
    </Modal>
  )
}

interface ReceiptLine { materialId?: number; packageId?: number; packageCount?: number; expiryDate?: Dayjs; note?: string }

/** Nhập kho: mỗi dòng = 1 lô (quy cách × số gói, một hạn sử dụng chung). */
export function ReceiptModal({ open, materials, initialMaterialId, onClose }: {
  open: boolean; materials: Material[]; initialMaterialId?: number; onClose: () => void
}) {
  const [form] = Form.useForm()
  const lines: ReceiptLine[] = Form.useWatch('lines', form) ?? []
  const save = useAction(coreApi.receiveMaterials, REFRESH, 'Đã nhập kho')
  const byId = new Map(materials.map((m) => [m.id, m]))
  const submit = (v: { receivedDate?: Dayjs; note?: string; lines: ReceiptLine[] }) => save.mutate({
    receivedDate: v.receivedDate?.format('YYYY-MM-DD'),
    note: v.note,
    lines: v.lines.map((l) => ({
      materialId: l.materialId!, packageId: l.packageId!, packageCount: l.packageCount!,
      expiryDate: l.expiryDate!.format('YYYY-MM-DD'), note: l.note,
    })),
  }, { onSuccess: onClose })
  return (
    <Modal open={open} title="Nhập kho" footer={null} onCancel={onClose} width={960} destroyOnHidden>
      <Form form={form} layout="vertical" onFinish={submit} preserve={false}
        initialValues={{ receivedDate: dayjs(), lines: [{ materialId: initialMaterialId, packageCount: 1 }] }}>
        <Space wrap align="start">
          <Form.Item name="receivedDate" label="Ngày nhập" rules={[{ required: true }]}>
            <DatePicker format="DD/MM/YYYY" disabledDate={(d) => d.isAfter(dayjs(), 'day')} />
          </Form.Item>
          <Form.Item name="note" label="Ghi chú phiếu" style={{ minWidth: 360 }}><Input maxLength={255} placeholder="Nhà cung cấp, số hóa đơn…" /></Form.Item>
        </Space>
        <Form.List name="lines">
          {(fields, { add, remove }) => (
            <>
              {fields.map((f) => {
                const line = lines[f.name] ?? {}
                const m = line.materialId ? byId.get(line.materialId) : undefined
                const pkg = m?.packages.find((p) => p.id === line.packageId)
                const total = pkg && line.packageCount ? pkg.size * line.packageCount : null
                return (
                  <Space key={f.key} align="start" wrap style={{ display: 'flex', borderTop: '1px dashed #eee', paddingTop: 8 }}>
                    <Form.Item name={[f.name, 'materialId']} label="Nguyên liệu" rules={[{ required: true, message: 'Chọn nguyên liệu' }]} style={{ width: 220 }}>
                      <Select showSearch optionFilterProp="label" options={materials.map((x) => ({ value: x.id, label: x.name }))}
                        onChange={(id: number) => {
                          const first = byId.get(id)?.packages[0]
                          form.setFieldValue(['lines', f.name, 'packageId'], first?.id)
                        }} />
                    </Form.Item>
                    <Form.Item name={[f.name, 'packageId']} label="Quy cách" rules={[{ required: true, message: 'Chọn quy cách' }]} style={{ width: 200 }}
                      extra={m && !m.packages.length ? <span className="a-danger small">Chưa có quy cách — thêm ở nút “Quy cách”</span> : undefined}>
                      <Select disabled={!m} options={(m?.packages ?? []).map((p) => ({ value: p.id, label: `${p.name} (${num(p.size)} ${m!.unit})` }))} />
                    </Form.Item>
                    <Form.Item name={[f.name, 'packageCount']} label="Số lượng (gói)" rules={[{ required: true }]} style={{ width: 120 }}
                      extra={total != null ? `= ${num(total)} ${m!.unit}` : undefined}>
                      <InputNumber min={0.01} style={{ width: '100%' }} />
                    </Form.Item>
                    <Form.Item name={[f.name, 'expiryDate']} label="Hạn sử dụng" rules={[{ required: true, message: 'Nhập hạn' }]}>
                      <DatePicker format="DD/MM/YYYY" disabledDate={(d) => d.isBefore(dayjs(), 'day')} />
                    </Form.Item>
                    <Form.Item name={[f.name, 'note']} label="Ghi chú lô" style={{ width: 150 }}><Input maxLength={255} /></Form.Item>
                    {fields.length > 1 && <Button type="text" icon={<MinusCircleOutlined />} style={{ marginTop: 30 }} onClick={() => remove(f.name)} />}
                  </Space>
                )
              })}
              <Button type="dashed" icon={<PlusOutlined />} onClick={() => add({ packageCount: 1 })} style={{ marginBottom: 16 }}>Thêm dòng</Button>
            </>
          )}
        </Form.List>
        <Button type="primary" htmlType="submit" block loading={save.isPending}>Nhập kho ({lines.length} lô)</Button>
      </Form>
    </Modal>
  )
}

/** Quy cách đóng gói của một nguyên liệu: 1 gói = size đơn vị tính. */
export function PackagesModal({ material, onClose }: { material: Material | null; onClose: () => void }) {
  const [form] = Form.useForm()
  const [editing, setEditing] = useState<MaterialPackage | null>(null)
  const add = useAction((v: MaterialPackagePayload) => coreApi.addMaterialPackage(material!.id, v), REFRESH)
  const update = useAction((v: MaterialPackagePayload & { id: number }) => coreApi.updateMaterialPackage(v.id, v), REFRESH)
  const remove = useAction(coreApi.deleteMaterialPackage, REFRESH, 'Đã xóa')
  const submit = (v: MaterialPackagePayload) => {
    const done = { onSuccess: () => { form.resetFields(); setEditing(null) } }
    if (editing) update.mutate({ ...v, id: editing.id }, done)
    else add.mutate(v, done)
  }
  const unit = material?.unit ?? ''
  return (
    <Modal open={!!material} title={`Quy cách đóng gói · ${material?.name ?? ''}`} footer={null} onCancel={() => { setEditing(null); onClose() }} width={560} destroyOnHidden>
      <Table rowKey="id" size="small" pagination={false} dataSource={material?.packages ?? []} locale={{ emptyText: 'Chưa có quy cách' }}
        columns={[
          { title: 'Tên', dataIndex: 'name' },
          { title: 'Dung tích 1 gói', align: 'right', render: (_, p) => `${num(p.size)} ${unit}` },
          {
            title: '', width: 120, render: (_, p) => (
              <Space size={4}>
                <Button size="small" onClick={() => { setEditing(p); form.setFieldsValue({ name: p.name, size: p.size }) }}>Sửa</Button>
                <Popconfirm title="Xóa quy cách? Lô đã nhập vẫn giữ quy cách cũ." onConfirm={() => remove.mutate(p.id)}>
                  <Button size="small" danger icon={<DeleteOutlined />} />
                </Popconfirm>
              </Space>
            ),
          },
        ]} />
      <Form form={form} layout="inline" onFinish={submit} style={{ marginTop: 16, rowGap: 8 }}>
        <Form.Item name="name" rules={[{ required: true, message: 'Nhập tên' }]}><Input placeholder="vd. Hộp 1 lít" maxLength={50} /></Form.Item>
        <Form.Item name="size" rules={[{ required: true, message: 'Nhập dung tích' }]}>
          <InputNumber min={0.01} placeholder="Dung tích" addonAfter={unit} style={{ width: 160 }} />
        </Form.Item>
        <Space>
          <Button type="primary" htmlType="submit" loading={add.isPending || update.isPending}>{editing ? 'Lưu' : 'Thêm'}</Button>
          {editing && <Button onClick={() => { setEditing(null); form.resetFields() }}>Hủy</Button>}
        </Space>
      </Form>
    </Modal>
  )
}

/** Danh mục đơn vị tính dùng chung: đổi tên thì nguyên liệu đổi theo; đang dùng thì không xóa được. */
export function UnitsModal({ open, canEdit, onClose }: { open: boolean; canEdit: boolean; onClose: () => void }) {
  const { data = [], isLoading } = useQuery({ queryKey: ['units'], queryFn: coreApi.units, enabled: open })
  const [name, setName] = useState('')
  const [edit, setEdit] = useState<{ id: number; name: string } | null>(null)
  const create = useAction(coreApi.createUnit, REFRESH)
  const rename = useAction((v: { id: number; name: string }) => coreApi.updateUnit(v.id, v.name), REFRESH)
  const remove = useAction(coreApi.deleteUnit, REFRESH, 'Đã xóa')
  return (
    <Modal open={open} title="Đơn vị tính dùng chung" footer={null} onCancel={onClose} width={480}>
      <Table<Unit> rowKey="id" size="small" loading={isLoading} dataSource={data} pagination={false}
        columns={[
          {
            title: 'Đơn vị', render: (_, u) => (edit?.id === u.id
              ? <Input size="small" autoFocus value={edit.name} maxLength={20} onChange={(e) => setEdit({ id: u.id, name: e.target.value })}
                  onPressEnter={() => edit.name.trim() && rename.mutate(edit, { onSuccess: () => setEdit(null) })} />
              : u.name),
          },
          { title: 'Nguyên liệu dùng', align: 'right', render: (_, u) => u.materialCount },
          {
            title: '', width: 130, render: (_, u) => canEdit && (edit?.id === u.id
              ? <Space size={4}>
                  <Button size="small" type="primary" disabled={!edit.name.trim()} onClick={() => rename.mutate(edit, { onSuccess: () => setEdit(null) })}>Lưu</Button>
                  <Button size="small" onClick={() => setEdit(null)}>Hủy</Button>
                </Space>
              : <Space size={4}>
                  <Button size="small" onClick={() => setEdit({ id: u.id, name: u.name })}>Sửa</Button>
                  <Popconfirm title="Xóa đơn vị?" disabled={u.materialCount > 0} onConfirm={() => remove.mutate(u.id)}>
                    <Tooltip title={u.materialCount > 0 ? 'Đang có nguyên liệu dùng' : undefined}>
                      <Button size="small" danger icon={<DeleteOutlined />} disabled={u.materialCount > 0} />
                    </Tooltip>
                  </Popconfirm>
                </Space>),
          },
        ]} />
      {canEdit && (
        <Space.Compact style={{ width: '100%', marginTop: 12 }}>
          <Input placeholder="Thêm đơn vị (vd. thùng)" value={name} maxLength={20} onChange={(e) => setName(e.target.value)}
            onPressEnter={() => name.trim() && create.mutate(name.trim(), { onSuccess: () => setName('') })} />
          <Button type="primary" disabled={!name.trim()} loading={create.isPending}
            onClick={() => create.mutate(name.trim(), { onSuccess: () => setName('') })}>Thêm</Button>
        </Space.Compact>
      )}
    </Modal>
  )
}
