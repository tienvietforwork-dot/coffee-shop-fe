import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Card, Descriptions, Divider, Drawer, Dropdown, Form, Input, InputNumber, message, Modal, Popconfirm, Select, Space, Table, Tag, Tooltip, Typography } from 'antd';
import type { MenuProps, TableColumnsType } from 'antd';
import { DeleteOutlined, EditOutlined, EyeOutlined, MoreOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons';
import { useAction } from '@/admin/components/useCrud';
import { MoneyInput } from '@/admin/components/MoneyInput';
import { ServiceGate } from '@/admin/components/ServiceGate';
import { errorMessage } from '@/api/client';
import { crmApi } from '@/api/crm';
import { promotionsApi, type CustomerGroupStatus, type PromotionStatus, type Voucher, type VoucherBundle, type VoucherBundleItem, type VoucherBundleSavePayload } from '@/api/promotions';
import { money } from '@/lib/format';
import { CUSTOMER_GROUP } from './Promotion';
import { SellBundleModal } from './SellBundleModal';
type BundleActionPayload = { id: number; op: 'activateVoucherBundle' | 'pauseVoucherBundle' | 'endVoucherBundle' | 'cloneVoucherBundle' | 'removeVoucherBundle'; };
type RawVoucherBundleItem = VoucherBundleItem & { voucher_id?: number | string; quantity_per_bundle?: number; bundle_item_value?: number; };
type VoucherBundleResponseDto = { id?: number; code: string; name: string; price: number; bundleValue: number; validDays: number; quantity: number; maxQuantity: number; customerGroupStatus: CustomerGroupStatus; customerGroupId?: number | null; status: PromotionStatus; voucherBundleItem?: RawVoucherBundleItem[]; voucherBundleItems?: RawVoucherBundleItem[]; items?: RawVoucherBundleItem[]; bundleItems?: RawVoucherBundleItem[]; voucherBundleItemResponses?: RawVoucherBundleItem[]; bundleItemList?: RawVoucherBundleItem[]; customerGroupName?: string | null; data?: VoucherBundleResponseDto; };
type VoucherBundleDetailDto = VoucherBundleResponseDto;
const BUNDLE_QUERY_KEYS = [['voucher-bundles'], ['vouchers']];
const PROMOTION_STATUS_META: Record<PromotionStatus, { label: string; color: string }> = { ACTIVE: { label: 'Đang hoạt động', color: 'green' }, PAUSED: { label: 'Tạm dừng', color: 'gold' }, DRAFT: { label: 'Bản nháp', color: 'default' }, ENDED: { label: 'Đã kết thúc', color: 'red' }, };
type VoucherBundleFormItem = { id?: number; voucherId?: number; quantityPerBundle: number; };
type VoucherBundleFormValues = { code?: string; name: string; price: number; validDays: number; maxQuantity: number; customerGroupStatus: CustomerGroupStatus; customerGroupId?: number; items: VoucherBundleFormItem[]; };
function normalizeSearchText(value?: string | number | null): string { return String(value ?? '') .normalize('NFD') .replace(/[\u0300-\u036f]/g, '') .replace(/đ/g, 'd') .replace(/Đ/g, 'D') .toLowerCase() .trim(); }
function unwrapBundle(raw?: VoucherBundleDetailDto | null): VoucherBundleDetailDto | null { if (!raw) return null; if (raw.data && typeof raw.data === 'object' && 'code' in raw.data) { return { ...raw, ...raw.data }; } return raw; }
function extractBundleItems(rawBundle?: VoucherBundleDetailDto | null): RawVoucherBundleItem[] { const bundle = unwrapBundle(rawBundle); if (!bundle) return []; const candidates = [ bundle.voucherBundleItem, bundle.voucherBundleItems, bundle.items, bundle.bundleItems, bundle.voucherBundleItemResponses, bundle.bundleItemList, ]; for (const list of candidates) { if (Array.isArray(list)) { return list.map(item => ({ ...item, voucherId: Number(item.voucherId ?? item.voucher_id ?? 0), quantityPerBundle: item.quantityPerBundle ?? item.quantity_per_bundle ?? 1, bundleItemValue: item.bundleItemValue ?? item.bundle_item_value ?? 0, })); } } return []; }
function dedupeBundleFormItems(items: VoucherBundleFormItem[] = []): VoucherBundleFormItem[] { const byVoucherId = new Map<number, VoucherBundleFormItem>(); const unassigned: VoucherBundleFormItem[] = []; for (const item of items) { if (item.voucherId === undefined || item.voucherId === null) { unassigned.push({ id: item.id, voucherId: undefined, quantityPerBundle: Math.max(1, Number(item.quantityPerBundle ?? 1)), }); continue; } const voucherId = Number(item.voucherId); const qty = Math.max(1, Number(item.quantityPerBundle ?? 1)); const existing = byVoucherId.get(voucherId); if (!existing) { byVoucherId.set(voucherId, { id: item.id, voucherId, quantityPerBundle: qty }); } else { existing.quantityPerBundle = Math.max(1, Number(existing.quantityPerBundle ?? 1)) + qty; } } return [...byVoucherId.values(), ...unassigned]; }
function getBundleFormValues(bundle?: VoucherBundleDetailDto | null): VoucherBundleFormValues { const normalized = unwrapBundle(bundle); const existingItems = extractBundleItems(normalized); return { code: normalized?.code ?? '', name: normalized?.name ?? '', price: normalized?.price ?? 0, validDays: normalized?.validDays ?? 30, maxQuantity: normalized?.maxQuantity ?? 1, customerGroupStatus: normalized?.customerGroupStatus ?? 'ALL', customerGroupId: normalized?.customerGroupId || undefined, items: dedupeBundleFormItems( existingItems.map(item => ({ id: item.id, voucherId: item.voucherId || undefined, quantityPerBundle: item.quantityPerBundle ?? 1, })), ), }; }
function buildBundlePayload(values: VoucherBundleFormValues, bundleId?: number): VoucherBundleSavePayload { const trimmedCode = values.code?.trim(); return { id: bundleId, ...(trimmedCode ? { code: trimmedCode } : {}), name: values.name.trim(), price: Number(values.price ?? 0), validDays: Number(values.validDays ?? 1), maxQuantity: Number(values.maxQuantity ?? 1), customerGroupStatus: values.customerGroupStatus, customerGroupId: values.customerGroupStatus === 'CUSTOMER_GROUP' ? (values.customerGroupId ?? null) : null, items: (values.items ?? []) .filter((item): item is { id?: number; voucherId: number; quantityPerBundle: number } => item.voucherId !== undefined) .map(item => ({ ...(item.id !== undefined ? { id: item.id } : {}), voucherId: item.voucherId, quantityPerBundle: Number(item.quantityPerBundle ?? 1), })), }; }
function updateBundleList(current: VoucherBundle[] | undefined, payload: VoucherBundleSavePayload, saved: VoucherBundle): VoucherBundle[] | undefined { if (saved.id === undefined) return current; const list = current ?? []; const index = list.findIndex(item => item.id === saved.id || (payload.id !== undefined && item.id === payload.id)); const merged: VoucherBundle = { ...(index >= 0 ? list[index] : {}), ...payload, ...saved, id: saved.id, }; return index < 0 ? [merged, ...list] : list.map((item, i) => (i === index ? merged : item)); }
function runBundleAction(action: BundleActionPayload) { return promotionsApi[action.op](action.id); }
export default function VoucherBundleTab() {
  const queryClient = useQueryClient();
  const [form] = Form.useForm<VoucherBundleFormValues>();
  const [bulkQtyForm] = Form.useForm<{ quantityPerBundle: number }>();
  const [keyword, setKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState<PromotionStatus | undefined>();
  const [groupFilter, setGroupFilter] = useState<CustomerGroupStatus | undefined>();
  const [groupFilterOpen, setGroupFilterOpen] = useState(false);
  const [editBundle, setEditBundle] = useState<VoucherBundleDetailDto | null>(null);
  const [detailBundle, setDetailBundle] = useState<VoucherBundleDetailDto | null>(null);
  const [sellBundle, setSellBundle] = useState<VoucherBundle | null>(null);
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const customerGroupStatus = Form.useWatch('customerGroupStatus', form) ?? 'ALL';
  const watchedItems = Form.useWatch('items', form) ?? [];
  const bundlesQuery = useQuery({ queryKey: ['voucher-bundles'], queryFn: promotionsApi.voucherBundles, retry: false, });
  const vouchersQuery = useQuery({ queryKey: ['vouchers'], queryFn: promotionsApi.vouchers, retry: false, });
  const groupsQuery = useQuery({ queryKey: ['crm-groups'], queryFn: crmApi.groups, enabled: (bundlesQuery.data ?? []).some(b => b.customerGroupStatus === 'CUSTOMER_GROUP' && !!b.customerGroupId) || (editBundle !== null && customerGroupStatus === 'CUSTOMER_GROUP') || groupFilterOpen, retry: false, });
  const detailId = detailBundle?.id ?? null;
  const detailQuery = useQuery({ queryKey: ['voucher-bundle-detail', detailId], queryFn: () => promotionsApi.voucherBundleDetail(detailId!) as Promise<VoucherBundleDetailDto>, enabled: detailId !== null, retry: false, staleTime: 0, refetchOnMount: 'always', });
  const saveBundle = useAction(promotionsApi.saveVoucherBundle, BUNDLE_QUERY_KEYS);
  const bundleAction = useAction(runBundleAction, BUNDLE_QUERY_KEYS, 'Thao tác gói voucher thành công');
  const vouchers = vouchersQuery.data ?? [];
  const groups = groupsQuery.data ?? [];
  const selectableVouchers = useMemo( () => vouchers.filter((v): v is Voucher & { id: number } => v.id !== undefined), [vouchers], );
  const allVouchersAdded = selectableVouchers.length > 0 && watchedItems.length >= selectableVouchers.length;
  const voucherMap = useMemo(() => { const map = new Map<number, Voucher>(); for (const v of vouchers) { if (v.id !== undefined) map.set(Number(v.id), v); } return map; }, [vouchers]);
  const groupNameMap = useMemo(() => { const map = new Map<number, string>(); for (const g of groups) { map.set(Number(g.id), g.name); } return map; }, [groups]);
  useEffect(() => { if (editBundle === null) return; form.setFieldsValue(getBundleFormValues(editBundle.id ? editBundle : undefined)); }, [editBundle, form]);
  useEffect(() => { if (customerGroupStatus === 'ALL') { form.setFieldValue('customerGroupId', undefined); } }, [customerGroupStatus, form]);
  const bundles = useMemo(() => { const q = normalizeSearchText(keyword); return (bundlesQuery.data ?? []).filter(bundle => { if (statusFilter && bundle.status !== statusFilter) return false; if (groupFilter && bundle.customerGroupStatus !== groupFilter) return false; if (q) { const hay = normalizeSearchText(`${bundle.code} ${bundle.name}`); if (!hay.includes(q)) return false; } return true; }); }, [bundlesQuery.data, keyword, statusFilter, groupFilter]);
  const mergedDetailBundle: VoucherBundleDetailDto | null = useMemo(() => { if (!detailBundle) return null; const fresh = unwrapBundle(detailQuery.data); const freshItems = extractBundleItems(fresh); const fallbackItems = extractBundleItems(detailBundle); const resolvedItems = freshItems.length > 0 ? freshItems : fallbackItems; return { ...detailBundle, ...fresh, voucherBundleItem: resolvedItems, voucherBundleItems: resolvedItems, }; }, [detailBundle, detailQuery.data]);
  const detailItems = useMemo(() => extractBundleItems(mergedDetailBundle), [mergedDetailBundle]);
  const openCreateModal = () => { setSelectedRowKeys([]); setEditBundle({} as VoucherBundleDetailDto); };
  const openEditModal = async (bundle: VoucherBundle) => { setSelectedRowKeys([]); let current: VoucherBundleDetailDto = bundle; setEditBundle(current); if (bundle.id !== undefined) { try { const fresh = (await promotionsApi.voucherBundleDetail(bundle.id)) as VoucherBundleDetailDto; const freshItems = extractBundleItems(fresh); const fallbackItems = extractBundleItems(bundle); const resolvedItems = freshItems.length > 0 ? freshItems : fallbackItems; current = { ...bundle, ...unwrapBundle(fresh), voucherBundleItem: resolvedItems, voucherBundleItems: resolvedItems, }; setEditBundle(current); } catch (err) { console.warn('Không tải được chi tiết mới nhất của gói voucher:', err); } } };
  const closeEditModal = () => { setSelectedRowKeys([]); setEditBundle(null); form.resetFields(); };
  const openDetailDrawer = (bundle: VoucherBundle) => { setDetailBundle(bundle); };
  const handleBulkUpdateQty = async () => { try { const { quantityPerBundle } = await bulkQtyForm.validateFields(); const currentItems = [...(form.getFieldValue('items') ?? [])]; const selectedSet = new Set(selectedRowKeys.map(Number)); const nextItems = currentItems.map((item, idx) => selectedSet.has(idx) ? { ...item, quantityPerBundle } : item, ); form.setFieldsValue({ items: nextItems }); setBulkModalOpen(false); bulkQtyForm.resetFields(); message.success('Đã cập nhật số lượng cho các dòng đã chọn'); } catch (err) { if (err && typeof err === 'object' && 'errorFields' in err) { return; } throw err; } };
  const columns: TableColumnsType<VoucherBundle> = [
    { title: 'Mã / Tên gói', key: 'codeName', width: 240, render: (_, record) => ( <> <b>{record.code}</b> <div className="a-muted small">{record.name}</div> </> ), },
    { title: 'Giá bán', dataIndex: 'price', key: 'price', align: 'right', render: (val: number) => money(val), },
    { title: 'Giá trị gói', dataIndex: 'bundleValue', key: 'bundleValue', align: 'right', render: (val: number) => <b>{money(val)}</b>, },
    { title: 'Hạn dùng', dataIndex: 'validDays', key: 'validDays', align: 'center', render: (days: number) => `${days} ngày`, },
    { title: 'Đã phát / Tối đa', key: 'qty', align: 'center', render: (_, record) => `${record.quantity ?? 0} / ${record.maxQuantity}`, },
    { title: 'Đối tượng', key: 'group', render: (_, record) => { if (record.customerGroupStatus !== 'CUSTOMER_GROUP') { return <Tag color="blue">Tất cả khách hàng</Tag>; } const bundleRecord = record as VoucherBundleResponseDto; const label = bundleRecord.customerGroupName || (record.customerGroupId ? groupNameMap.get(Number(record.customerGroupId)) : undefined) || `Nhóm #${record.customerGroupId ?? ''}`; return <Tag color="purple">{label}</Tag>; }, },
    { title: 'Trạng thái', dataIndex: 'status', key: 'status', render: (status: PromotionStatus) => { const meta = PROMOTION_STATUS_META[status]; return <Tag color={meta?.color ?? 'default'}>{meta?.label ?? status}</Tag>; }, },
    { title: 'Thao tác', key: 'actions', width: 170, render: (_, record) => {
        const canEdit = record.status === 'DRAFT' || record.status === 'PAUSED';
        const menuItems: MenuProps['items'] = [
          ...(record.status === 'DRAFT' || record.status === 'PAUSED' ? [{ key: 'activateVoucherBundle', label: 'Kích hoạt' }] : []),
          ...(record.status === 'ACTIVE' ? [{ key: 'sellVoucherBundle', label: 'Đăng ký cho khách' }, { key: 'pauseVoucherBundle', label: 'Tạm dừng' }] : []),
          ...(record.status === 'ACTIVE' || record.status === 'PAUSED' ? [{ key: 'endVoucherBundle', label: 'Kết thúc', danger: true }] : []), { key: 'cloneVoucherBundle', label: 'Nhân bản' },
        ];
        return (
          <Space size={5} style={{ display: 'flex', width: '100%', justifyContent: 'flex-end' }}>
            {canEdit && ( <Tooltip title="Sửa gói voucher" placement="top"> <Button type="text" size="small" aria-label="Sửa gói voucher" icon={<EditOutlined />} onClick={() => void openEditModal(record)} /> </Tooltip> )}
            <Tooltip title="Xem chi tiết" placement="top"> <Button type="text" size="small" aria-label="Xem chi tiết" icon={<EyeOutlined />} onClick={() => openDetailDrawer(record)} /> </Tooltip>
            {record.status === 'DRAFT' && ( <Popconfirm title="Xóa bản nháp gói voucher?" description={`Xóa "${record.name}"? Thao tác này không thể hoàn tác.`} okText="Xóa" cancelText="Hủy" okButtonProps={{ danger: true }} placement="topRight" onConfirm={() => { if (record.id === undefined) return; bundleAction.mutate({ id: record.id, op: 'removeVoucherBundle' }); }} > <Button type="text" danger size="small" aria-label="Xóa bản nháp" icon={<DeleteOutlined />} /> </Popconfirm> )}
            <Dropdown overlayClassName="promotion-action-menu" trigger={['click']} menu={{
                items: menuItems,
                onClick: ({ key }) => {
                  if (record.id === undefined) return;
                  if (key === 'sellVoucherBundle') { setSellBundle(record); return; }
                  if ( key === 'activateVoucherBundle' || key === 'pauseVoucherBundle' || key === 'endVoucherBundle' || key === 'cloneVoucherBundle' ) {
                    const targetId = record.id;
                    bundleAction.mutate(
                      { id: targetId, op: key },
                      { onSuccess: () => { const nextStatus: PromotionStatus | undefined = key === 'activateVoucherBundle' ? 'ACTIVE' : key === 'pauseVoucherBundle' ? 'PAUSED' : key === 'endVoucherBundle' ? 'ENDED' : undefined; if (!nextStatus) return; queryClient.setQueryData<VoucherBundle[]>(['voucher-bundles'], current => current?.map(item => (item.id === targetId ? { ...item, status: nextStatus } : item)), ); }, },
                    ); } }, }} >
              <Button type="text" size="small" aria-label="Thao tác khác" icon={<MoreOutlined />} />
            </Dropdown>
          </Space>
        );
      },
    },
  ];

  const detailItemColumns: TableColumnsType<VoucherBundleItem> = [
    { title: 'Voucher', key: 'voucher', render: (_, item) => { const mapped = voucherMap.get(Number(item.voucherId)); return ( <Space direction="vertical" size={0}> <Typography.Text strong>{item.voucherCode || mapped?.code || `#${item.voucherId}`}</Typography.Text> <Typography.Text type="secondary">{item.voucherName || mapped?.name || '—'}</Typography.Text> </Space> ); }, },
    { title: 'SL / gói', dataIndex: 'quantityPerBundle', key: 'quantityPerBundle', align: 'center' },
    { title: 'Giá trị thành phần', dataIndex: 'bundleItemValue', key: 'bundleItemValue', align: 'right', render: (val: number) => money(val ?? 0), },
  ];
const isTableLoading = bundlesQuery.isLoading || bundlesQuery.isFetching || saveBundle.isPending || (bundleAction.isPending && bundleAction.variables?.op !== 'removeVoucherBundle');

  return (
    <ServiceGate module="Khuyến mãi" loading={bundlesQuery.isLoading} error={bundlesQuery.error}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 16 }}>
        <Space wrap style={{ flex: '1 1 auto' }}>
          <Input allowClear prefix={<SearchOutlined />} placeholder="Tìm mã hoặc tên gói..." style={{ width: 260 }} value={keyword} onChange={e => setKeyword(e.target.value)} />
          <Select<PromotionStatus> allowClear aria-label="Lọc trạng thái gói" placeholder="Trạng thái" popupClassName="promotion-dropdown" style={{ width: 185 }} value={statusFilter} onChange={setStatusFilter} options={Object.entries(PROMOTION_STATUS_META).map(([value, meta]) => ({ value: value as PromotionStatus, label: meta.label, }))} />
          <Select<CustomerGroupStatus> allowClear aria-label="Lọc đối tượng khách hàng" placeholder="Đối tượng" popupClassName="promotion-dropdown" style={{ width: 205 }} value={groupFilter} onChange={setGroupFilter} onOpenChange={setGroupFilterOpen} options={[ { value: 'ALL', label: 'Tất cả khách hàng' }, { value: 'CUSTOMER_GROUP', label: 'Theo nhóm khách hàng' }, ]} />
        </Space>
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreateModal}> Thêm gói voucher </Button>
      </div>

      <Table<VoucherBundle> className="promotion-table" rowKey={record => record.id ?? record.code} columns={columns} dataSource={bundles} loading={isTableLoading} locale={{ emptyText: 'Chưa có gói voucher nào' }} pagination={{ size: 'small' }} />

      <Modal open={editBundle !== null} title={editBundle?.id ? `Sửa gói voucher (${editBundle.code})` : 'Thêm gói voucher'} footer={null} width={820} className="voucher-form-modal" destroyOnHidden onCancel={closeEditModal} >
        <Form key={editBundle?.id ?? 'create'} form={form} layout="vertical" className="voucher-form" initialValues={getBundleFormValues(editBundle?.id ? editBundle : undefined)} onValuesChange={(changedValues, allValues) => {
            if (!changedValues.items || !Array.isArray(allValues.items)) return;
            const seen = new Set<number>();
            let hasDuplicate = false;
            const cleaned = allValues.items.map((item: VoucherBundleFormItem) => { if (!item?.voucherId) return item; const id = Number(item.voucherId); if (seen.has(id)) { hasDuplicate = true; return { ...item, voucherId: undefined }; } seen.add(id); return item; });
            if (hasDuplicate) { form.setFieldValue('items', cleaned); message.warning('Mỗi voucher chỉ được thêm vào gói 1 lần'); }
          }}
          onFinish={values => {
            const dedupedItems = dedupeBundleFormItems(values.items ?? []).filter( (item): item is { id?: number; voucherId: number; quantityPerBundle: number } => item.voucherId !== undefined, );
            if (dedupedItems.length === 0) { message.error('Vui lòng thêm ít nhất 1 voucher thành phần'); return; }
            const payload = buildBundlePayload({ ...values, items: dedupedItems }, editBundle?.id);
            saveBundle.mutate(payload, { onSuccess: async saved => { queryClient.setQueryData<VoucherBundle[]>(['voucher-bundles'], current => updateBundleList(current, payload, saved), ); await queryClient.invalidateQueries({ queryKey: ['voucher-bundles'], exact: true }); closeEditModal(); }, onError: err => message.error(errorMessage(err)), });
          }}
        >
          <div className="voucher-form-grid">
            <Form.Item name="code" label="Mã gói (để trống để tự sinh)"> <Input disabled={Boolean(editBundle?.id)} placeholder="VD: VB_001" maxLength={50} /> </Form.Item>
            <Form.Item name="name" label="Tên gói voucher" rules={[{ required: true, message: 'Nhập tên gói voucher' }, { max: 150 }]} > <Input placeholder="VD: Combo Cà Phê Sáng" maxLength={150} /> </Form.Item>
          </div>

          <div className="voucher-form-grid">
            <Form.Item name="price" label="Giá bán" rules={[{ required: true, message: 'Nhập giá bán' }]}> <MoneyInput min={0} /> </Form.Item>
            <Form.Item name="validDays" label="Hạn dùng (ngày)" rules={[{ required: true, message: 'Nhập hạn dùng' }, { type: 'number', min: 1 }]} > <InputNumber min={1} style={{ width: '100%' }} /> </Form.Item>
            <Form.Item name="maxQuantity" label="Số lượng tối đa" rules={[{ required: true, message: 'Nhập số lượng tối đa' }, { type: 'number', min: 1 }]} > <InputNumber min={1} style={{ width: '100%' }} /> </Form.Item>
          </div>

          <div className="voucher-form-grid">
            <Form.Item name="customerGroupStatus" label="Đối tượng khách hàng" rules={[{ required: true, message: 'Chọn đối tượng áp dụng' }]} > <Select<CustomerGroupStatus> options={[ { value: 'ALL', label: 'Tất cả khách hàng' }, { value: 'CUSTOMER_GROUP', label: 'Theo nhóm khách hàng' }, ]} /> </Form.Item>
            {customerGroupStatus === 'CUSTOMER_GROUP' && (
              <Form.Item name="customerGroupId" label="Nhóm khách hàng" rules={[{ required: true, message: 'Vui lòng chọn nhóm khách hàng' }]} >
                <Select allowClear showSearch placeholder="Chọn nhóm khách hàng" loading={groupsQuery.isFetching} optionFilterProp="label" options={groups.map(g => ({ value: g.id, label: g.name }))} />
              </Form.Item>
            )}
          </div>

          <Divider orientation="left">Voucher thành phần</Divider>
          <Card size="small" extra={ selectedRowKeys.length > 0 && (
                <Space size={6}>
                  <Button size="small" onClick={() => setBulkModalOpen(true)}> Sửa SL ({selectedRowKeys.length}) </Button>
                  <Button size="small" danger onClick={() => { const current = [...(form.getFieldValue('items') ?? [])]; const removeSet = new Set(selectedRowKeys.map(Number)); form.setFieldsValue({ items: current.filter((_, i) => !removeSet.has(i)) }); setSelectedRowKeys([]); }} > Xóa ({selectedRowKeys.length}) </Button>
                </Space>
              )
            }
          >
            <Form.List name="items">
              {(fields, { add, remove }) => {
                const rows = fields.map((field, index) => ({ key: field.key, name: field.name, index }));
                const itemColumns: TableColumnsType<(typeof rows)[number]> = [
                  { title: 'Voucher', key: 'voucherId', render: (_, row) => { const usedIds = new Set<number>(); watchedItems.forEach((it: VoucherBundleFormItem | undefined, idx: number) => { if (idx !== row.index && it?.voucherId !== undefined) { usedIds.add(Number(it.voucherId)); } }); return ( <Form.Item name={[row.name, 'voucherId']} style={{ marginBottom: 0 }} rules={[{ required: true, message: 'Chọn voucher' }]} > <Select showSearch placeholder="Chọn voucher" optionFilterProp="label" options={selectableVouchers.map(v => ({ value: v.id, label: `${v.code ?? ''} - ${v.name ?? ''}`, disabled: usedIds.has(Number(v.id)), }))} /> </Form.Item> ); }, },
                  { title: 'SL / gói', key: 'quantityPerBundle', width: 180, render: (_, row) => ( <Form.Item name={[row.name, 'quantityPerBundle']} style={{ marginBottom: 0 }} rules={[{ required: true, message: 'Nhập SL' }, { type: 'number', min: 1 }]} > <InputNumber min={1} style={{ width: '100%' }} /> </Form.Item> ), },
                  { title: '', key: 'del', width: 48, render: (_, row) => ( <Button type="text" danger aria-label="Xóa dòng" icon={<DeleteOutlined />} onClick={() => remove(row.name)} /> ), },
                ];
                return (
                  <Space direction="vertical" style={{ width: '100%' }} size="small">
                    <Table size="small" pagination={false} rowKey="key" dataSource={rows} columns={itemColumns} rowSelection={{ selectedRowKeys, onChange: setSelectedRowKeys }} />
                    <Button type="dashed" block icon={<PlusOutlined />} disabled={allVouchersAdded} onClick={() => add({ voucherId: undefined, quantityPerBundle: 1 })} > {allVouchersAdded ? 'Đã thêm tất cả voucher khả dụng' : 'Thêm voucher vào gói'} </Button>
                  </Space>
                );
              }}
            </Form.List>
          </Card>
          <Button type="primary" htmlType="submit" block loading={saveBundle.isPending} style={{ marginTop: 16 }}> Lưu gói voucher </Button>
        </Form>
      </Modal>

      <SellBundleModal bundle={sellBundle} onClose={() => setSellBundle(null)} />

      <Modal title="Sửa số lượng hàng loạt" open={bulkModalOpen} okText="Áp dụng" cancelText="Hủy" destroyOnHidden onOk={handleBulkUpdateQty} onCancel={() => setBulkModalOpen(false)} >
        <Form form={bulkQtyForm} layout="vertical" initialValues={{ quantityPerBundle: 1 }}> <Form.Item name="quantityPerBundle" label="Số lượng / gói mới" rules={[{ required: true, message: 'Nhập số lượng' }, { type: 'number', min: 1 }]} > <InputNumber min={1} style={{ width: '100%' }} /> </Form.Item> </Form>
      </Modal>

      <Drawer title={mergedDetailBundle ? `Chi tiết gói ${mergedDetailBundle.code}` : 'Chi tiết gói voucher'} open={detailBundle !== null} placement="right" width={640} destroyOnHidden onClose={() => setDetailBundle(null)} >
        {detailQuery.error && ( <Alert type="error" showIcon style={{ marginBottom: 12 }} message={errorMessage(detailQuery.error, 'Không thể tải chi tiết gói voucher')} /> )}
        {mergedDetailBundle && (
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Descriptions column={1} size="middle" colon={false} labelStyle={{ width: 170, color: '#8c8c8c', fontWeight: 400 }} contentStyle={{ color: '#262626' }} >
              <Descriptions.Item label="ID">{mergedDetailBundle.id ?? '—'}</Descriptions.Item>
              <Descriptions.Item label="Mã gói"> <b>{mergedDetailBundle.code}</b> </Descriptions.Item>
              <Descriptions.Item label="Tên gói">{mergedDetailBundle.name}</Descriptions.Item>
              <Descriptions.Item label="Giá bán">{money(mergedDetailBundle.price)}</Descriptions.Item>
              <Descriptions.Item label="Giá trị gói"> <b>{money(mergedDetailBundle.bundleValue)}</b> </Descriptions.Item>
              <Descriptions.Item label="Hạn dùng">{mergedDetailBundle.validDays} ngày</Descriptions.Item>
              <Descriptions.Item label="Đã phát">{mergedDetailBundle.quantity ?? 0}</Descriptions.Item>
              <Descriptions.Item label="Số lượng tối đa">{mergedDetailBundle.maxQuantity}</Descriptions.Item>
              <Descriptions.Item label="Đối tượng"> {mergedDetailBundle.customerGroupStatus === 'CUSTOMER_GROUP' ? ( <Tag color={CUSTOMER_GROUP.CUSTOMER_GROUP.color}> {mergedDetailBundle.customerGroupName || (mergedDetailBundle.customerGroupId ? groupNameMap.get(Number(mergedDetailBundle.customerGroupId)) : undefined) || `#${mergedDetailBundle.customerGroupId ?? '—'}`} </Tag> ) : mergedDetailBundle.customerGroupStatus === 'ALL' ? ( <Tag color={CUSTOMER_GROUP.ALL.color}>{CUSTOMER_GROUP.ALL.label}</Tag> ) : ( '—' )} </Descriptions.Item>
              <Descriptions.Item label="ID nhóm KH">{mergedDetailBundle.customerGroupId ?? '—'}</Descriptions.Item>
              <Descriptions.Item label="Trạng thái"> <Tag color={PROMOTION_STATUS_META[mergedDetailBundle.status]?.color}> {PROMOTION_STATUS_META[mergedDetailBundle.status]?.label ?? mergedDetailBundle.status} </Tag> </Descriptions.Item>
            </Descriptions>
              <Divider orientation="left">Danh sách voucher thành phần ({detailItems.length})</Divider>
            <Table<VoucherBundleItem> size="small" pagination={false} loading={detailQuery.isFetching} rowKey={(item, index) => item.id ?? `${item.voucherId}-${index}`} columns={detailItemColumns} dataSource={detailItems} locale={{ emptyText: 'Gói voucher chưa có voucher thành phần (kiểm tra response API chi tiết)' }} />
          </Space>
        )}
      </Drawer>
    </ServiceGate>
  );
}
