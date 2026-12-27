import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAction } from '@/admin/components/useCrud';
import { MoneyInput } from '@/admin/components/MoneyInput';
import { useMemo, useState } from 'react';
import dayjs, { type Dayjs } from 'dayjs';
import { CarOutlined, CoffeeOutlined, DeleteOutlined, DownloadOutlined, EditOutlined, EyeOutlined, GiftOutlined, GlobalOutlined, MoreOutlined, PlusOutlined, SearchOutlined, UserAddOutlined, UserOutlined, WalletOutlined, } from '@ant-design/icons';
import { Avatar, Button, DatePicker, Divider, Drawer, Dropdown, Form, Input, InputNumber, message, Modal, Popconfirm, Segmented, Select, Space, Spin, Switch, Table, Tag, Tooltip, type TableColumnsType } from 'antd';
import { ServiceGate } from '@/admin/components/ServiceGate';
import { errorMessage } from '@/api/client';
import { promotionsApi, type VoucherFormValues, type VoucherSavePayload, type Voucher, type VoucherDetail, type VoucherIssueRequest, type VoucherRecipientType, type VoucherScope, type PromotionType, VoucherStatus, } from '@/api/promotions';
import { crmApi } from '@/api/crm';
import { coreApi } from '@/api/core';
import type { Category, Coffee } from '@/api/types';
import { money, photoSrc } from '@/lib/format';
import { CUSTOMER_GROUP, CUSTOMER_GROUP_FILTER, PAYMENT_SCOPE_LABELS, PROMOTION_STATUS, PROMOTION_TYPE, PROMOTION_TYPE_FILTER, VOUCHER_SCOPE, VOUCHER_SCOPE_FILTER, VOUCHER_STATUS } from './Promotion';
type VouchersTabProps = { onSelectVoucherDetail?: (voucherId: number) => void; };
type VoucherActionPayload = | { id: number; op: 'activeVoucher' | 'pauseVoucher' | 'endVoucher' | 'cloneVoucher' | 'removeVoucher' } | { id: number; op: 'setAutoActivation'; enabled: boolean } | { id: number; op: 'setAutoIssue'; enabled: boolean; intervalHours?: number };
const VOUCHER_QUERY_KEYS = [['vouchers'], ['voucher-bundles'], ['menu'], ['voucher-details'], ['voucher-detail-list']];
const AUTO_ISSUE_INTERVAL_RULES = [ { required: true, message: 'Nhập khoảng cách giữa các lần phát' }, { type: 'number' as const, min: 0.000000001, max: 999999, message: 'Khoảng cách phải lớn hơn 0 và không vượt quá 999999 giờ' }, ];
const PAYMENT_SCOPE_OPTIONS = [ { value: 'CASH', label: 'Tiền mặt' }, { value: 'BANK_TRANSFER', label: 'Chuyển khoản' }, { value: 'E_WALLET', label: 'Ví điện tử' }, { value: 'CARD', label: 'Thẻ' }, ];
const VOUCHER_DETAIL_COLUMNS: TableColumnsType<VoucherDetail> = [
  { title: 'Mã voucher', dataIndex: 'code', key: 'code' },
  { title: 'Khách hàng', key: 'customer', render: (_, detail) => ( <> <div>{detail.customerName || '—'}</div> {detail.customerPhone && <div className="a-muted small">{detail.customerPhone}</div>} </> ), },
  { title: 'Trạng thái', dataIndex: 'status', key: 'status', render: (detailStatus: VoucherStatus) => { const statusInfo = VOUCHER_STATUS[detailStatus]; return <Tag color={statusInfo.color}>{statusInfo.label}</Tag>; }, },
];
function normalizeSearchText(value?: string | number | null): string { return String(value ?? '') .normalize('NFD') .replace(/[\u0300-\u036f]/g, '') .replace(/đ/g, 'd') .replace(/Đ/g, 'D') .toLowerCase() .trim(); }
function formatDiscountValue(voucher: Voucher): string { return (voucher.discountType ?? 'PERCENTAGE') === 'PERCENTAGE' ? `${voucher.discountValue}%` : money(voucher.discountValue); }
function isVoucherValidDuringRange(voucher: Voucher, range: [Dayjs, Dayjs]): boolean { const startDate = dayjs(voucher.startDate); const endDate = dayjs(voucher.endDate); const [rangeStart, rangeEnd] = range; return startDate.isValid() && endDate.isValid() && !startDate.isAfter(rangeEnd, 'day') && !endDate.isBefore(rangeStart, 'day'); }
function resolveScopeDetail(voucher: Voucher, coffeesById: Map<number, Coffee>, categories: Category[]): string { const coffeeId = Number(voucher.coffeeId); const categoryId = Number(voucher.categoryId); if (voucher.voucherScope === 'COFFEE') { if (voucher.coffeeScopeType === 'CATEGORIES') { const name = categories.find(category => category.id === categoryId)?.name; return `Danh mục: ${name ?? (categoryId > 0 ? `#${categoryId}` : '—')}`; } const name = coffeesById.get(coffeeId)?.name; return `Sản phẩm: ${name ?? (coffeeId > 0 ? `#${coffeeId}` : '—')}`; } if (voucher.voucherScope === 'PAYMENT') { const label = voucher.paymentScopeType ? PAYMENT_SCOPE_LABELS[voucher.paymentScopeType] || voucher.paymentScopeType : '—'; return `Phương thức: ${label}`; } return VOUCHER_SCOPE[voucher.voucherScope ?? 'ALL'].label; }
function getVoucherFormValues(voucher?: Voucher): VoucherFormValues { const start = voucher?.startDate && dayjs(voucher.startDate).isValid() ? dayjs(voucher.startDate) : dayjs(); const end = voucher?.endDate && dayjs(voucher.endDate).isValid() ? dayjs(voucher.endDate) : start.add(30, 'day'); return { code: voucher?.code ?? '', name: voucher?.name ?? '', discountType: voucher?.discountType ?? 'PERCENTAGE', discountValue: voucher?.discountValue, minOrderValue: voucher?.minOrderValue ?? 0, maxOrderValue: voucher?.maxOrderValue ?? 0, maxQuantity: voucher?.maxQuantity ?? 1, validDays: voucher?.validDays ?? 30, customerGroupStatus: voucher?.customerGroupStatus ?? 'ALL', customerGroupId: voucher?.customerGroupId || undefined, voucherScope: voucher?.voucherScope ?? 'ALL', coffeeScopeType: voucher?.coffeeScopeType ?? 'PRODUCTS', categoryId: voucher?.categoryId ?? undefined, coffeeId: voucher?.coffeeId ?? undefined, paymentScopeType: voucher?.paymentScopeType ?? 'CASH', autoActivationEnabled: voucher?.autoActivationStatus === 'ENABLED', autoIssueEnabled: voucher?.autoIssueEnabled ?? false, autoIssueIntervalHours: voucher?.autoIssueIntervalHours ?? undefined, dates: [start, end], }; }
function buildVoucherPayload(values: VoucherFormValues, voucherId: number | undefined): VoucherSavePayload { const [startDate, endDate] = values.dates; const isCoffeeScope = values.voucherScope === 'COFFEE'; return { id: voucherId, code: values.code, name: values.name, discountType: values.discountType, discountValue: values.discountValue ?? 0, minOrderValue: values.minOrderValue, maxOrderValue: values.maxOrderValue, maxQuantity: values.maxQuantity, validDays: values.validDays, customerGroupStatus: values.customerGroupStatus, customerGroupId: values.customerGroupStatus === 'CUSTOMER_GROUP' ? (values.customerGroupId ?? null) : null, voucherScope: values.voucherScope, coffeeScopeType: values.coffeeScopeType, categoryId: isCoffeeScope && values.coffeeScopeType === 'CATEGORIES' ? (values.categoryId ?? null) : null, coffeeId: isCoffeeScope && values.coffeeScopeType === 'PRODUCTS' ? (values.coffeeId ?? null) : null, paymentScopeType: values.voucherScope === 'PAYMENT' ? values.paymentScopeType : null, autoActivationStatus: values.autoActivationEnabled ? 'ENABLED' : 'DISABLED', autoIssueEnabled: values.autoIssueEnabled, autoIssueIntervalHours: values.autoIssueEnabled ? (values.autoIssueIntervalHours ?? null) : null, startDate: startDate.startOf('day').format('YYYY-MM-DDTHH:mm:ss'), endDate: endDate.endOf('day').format('YYYY-MM-DDTHH:mm:ss'), }; }
function updateVoucherList(current: Voucher[] | undefined, payload: VoucherSavePayload, savedVoucher: Voucher): Voucher[] | undefined { if (savedVoucher.id === undefined) return current; const vouchers = current ?? []; const index = vouchers.findIndex(voucher => voucher.id === savedVoucher.id || (payload.id !== undefined && voucher.id === payload.id)); const updatedVoucher: Voucher = { ...(index >= 0 ? vouchers[index] : {}), ...payload, ...savedVoucher, id: savedVoucher.id }; return index < 0 ? [updatedVoucher, ...vouchers] : vouchers.map((voucher, i) => (i === index ? updatedVoucher : voucher)); }
function runVoucherAction(action: VoucherActionPayload) { if (action.op === 'setAutoActivation') { return promotionsApi.setAutoActivation(action.id, action.enabled); } if (action.op === 'setAutoIssue') { return promotionsApi.setAutoIssue(action.id, action.enabled, action.intervalHours); } return promotionsApi[action.op](action.id); }
function VoucherScopeIcon({ voucher }: { voucher: Voucher }) { const scope = VOUCHER_SCOPE[voucher.voucherScope ?? 'ALL']; const icons = { global: <GlobalOutlined />, coffee: <CoffeeOutlined />, wallet: <WalletOutlined />, car: <CarOutlined />, }; return <Avatar shape="square" size={48} icon={icons[scope.icon]} style={{ backgroundColor: scope.backgroundColor, color: '#fff', fontSize: 22 }} />; }
function VoucherDetailContent({ voucher, coffeesById, categories, voucherDetails, detailsLoading, detailsError, onViewUsers, }: { voucher: Voucher; coffeesById: Map<number, Coffee>; categories: Category[]; voucherDetails: VoucherDetail[]; detailsLoading: boolean; detailsError: unknown; onViewUsers: (voucherId: number) => void; }) {
  const discount = PROMOTION_TYPE[voucher.discountType ?? 'PERCENTAGE'];
  const scope = VOUCHER_SCOPE[voucher.voucherScope ?? 'ALL'];
  const group = CUSTOMER_GROUP[voucher.customerGroupStatus ?? 'ALL'];
  const status = PROMOTION_STATUS[voucher.status];
  const rows: Array<[string, React.ReactNode]> = [
    ['Mã voucher', <b>{voucher.code}</b>],
    ['Tên voucher', voucher.name],
    [ 'Hình thức giảm', <Tag color={discount.color}> {discount.label}: {formatDiscountValue(voucher)} </Tag>, ],
    ['Trạng thái', <Tag color={status.color}>{status.label}</Tag>],
    ['Đơn tối thiểu', money(voucher.minOrderValue)],
    ['Đơn tối đa', money(voucher.maxOrderValue)],
    ['Số lượng phát hành', voucher.quantity ?? 0],
    ['Số lượt tối đa', voucher.maxQuantity ?? 0],
    ['Hạn dùng', `${voucher.validDays ?? 0} ngày`],
    [ 'Nhóm khách hàng', <Tag color={voucher.customerGroupStatus === 'CUSTOMER_GROUP' ? 'purple' : group.color}>{voucher.customerGroupStatus === 'CUSTOMER_GROUP' ? voucher.customerGroupName || 'Nhóm khách hàng' : group.label}</Tag>, ],
    ['Phạm vi áp dụng', <Tag color={scope.color}>{scope.label}</Tag>],
    ['Kích hoạt tự động', voucher.autoActivationStatus === 'ENABLED' ? 'Đang bật' : 'Đang tắt'],
    ['Tự động phát voucher', voucher.autoIssueEnabled ? 'Đang bật' : 'Đang tắt'],
    ['Khoảng cách phát', voucher.autoIssueIntervalHours ? `${voucher.autoIssueIntervalHours} giờ` : '—'],
    ['Chi tiết phạm vi', resolveScopeDetail(voucher, coffeesById, categories)],
    ['Ngày bắt đầu', dayjs(voucher.startDate).format('DD/MM/YYYY')],
    ['Ngày kết thúc', dayjs(voucher.endDate).format('DD/MM/YYYY')],
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {rows.map(([label, value]) => ( <div key={label} style={{ display: 'grid', gridTemplateColumns: '150px 1fr', gap: 12, alignItems: 'center' }}> <span className="a-muted">{label}</span> <span>{value}</span> </div> ))}
      <Divider style={{ margin: '8px 0' }}>Danh sách Người dùng trong Voucher</Divider>
      {Boolean(detailsError) && ( <div role="alert" style={{ color: '#cf1322', marginBottom: 8 }}> {errorMessage(detailsError, 'Không thể tải danh sách voucher detail')} </div> )}
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}> <Button size="small" icon={<UserOutlined />} disabled={voucher.id === undefined} onClick={() => voucher.id !== undefined && onViewUsers(voucher.id)}> Xem danh sách người dùng </Button> </div>
      <Table<VoucherDetail> rowKey="id" size="small" loading={detailsLoading} pagination={false} scroll={{ y: 300 }} columns={VOUCHER_DETAIL_COLUMNS} dataSource={voucherDetails} locale={{ emptyText: <span className="a-muted">Chưa có voucher detail</span> }} />
    </div> ); }
export default function VouchersTab({ onSelectVoucherDetail }: VouchersTabProps) {
  const queryClient = useQueryClient();
  const [form] = Form.useForm<VoucherFormValues>();
  const [issueForm] = Form.useForm<{ customerIds?: number[]; customerGroupId?: number; quantityPerCustomer: number }>();
  const [autoIssueForm] = Form.useForm<{ intervalHours?: number }>();
  const [edit, setEdit] = useState<Partial<Voucher> | null>(null);
  const [detailVoucher, setDetailVoucher] = useState<Voucher | null>(null);
  const [voucherForCustomers, setVoucherForCustomers] = useState<Voucher | null>(null);
  const [autoIssueVoucher, setAutoIssueVoucher] = useState<Voucher | null>(null);
  const [customerTargetType, setCustomerTargetType] = useState<VoucherRecipientType>('CUSTOMERS');
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerGroupFilterOpen, setCustomerGroupFilterOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [voucherId, setVoucherId] = useState<number>();
  const [, setPage] = useState(0);
  const [promotionTypeFilter, setPromotionTypeFilter] = useState<PromotionType>();
  const [voucherScopeFilter, setVoucherScopeFilter] = useState<VoucherScope>();
  const [customerGroupFilter, setCustomerGroupFilter] = useState<string>();
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs] | null>(null);
  const discountType = Form.useWatch('discountType', form);
  const voucherScope = Form.useWatch('voucherScope', form);
  const coffeeScopeType = Form.useWatch('coffeeScopeType', form);
  const customerGroupStatus = Form.useWatch('customerGroupStatus', form);
  const autoIssueEnabled = Form.useWatch('autoIssueEnabled', form);
  const issueGroupId = Form.useWatch('customerGroupId', issueForm);
  const issueCustomerIds = Form.useWatch('customerIds', issueForm) ?? [];
  const issueQuantityPerCustomer = Form.useWatch('quantityPerCustomer', issueForm) ?? 1;
  const { data = [], isLoading, isFetching, error, } = useQuery({ queryKey: ['vouchers'], queryFn: promotionsApi.vouchers, retry: false, });
  const { data: voucherBundles = [] } = useQuery({ queryKey: ['voucher-bundles'], queryFn: promotionsApi.voucherBundles, retry: false, });
  const { data: customerGroups = [], isLoading: isLoadingCustomerGroups, error: customerGroupsError, } = useQuery({ queryKey: ['crm-groups'], queryFn: crmApi.groups, enabled: data.some(voucher => voucher.customerGroupStatus === 'CUSTOMER_GROUP' && !!voucher.customerGroupId && !voucher.customerGroupName) || (edit !== null && customerGroupStatus === 'CUSTOMER_GROUP') || customerGroupFilterOpen || (voucherForCustomers !== null && customerTargetType === 'CUSTOMER_GROUP'), retry: false, });
  const { data: customers = [], isFetching: isLoadingCustomers, error: customerError, } = useQuery({ queryKey: ['crm-customer-options', customerSearch], queryFn: () => crmApi.customers(customerSearch || undefined), enabled: voucherForCustomers !== null && customerTargetType === 'CUSTOMERS', retry: false, });
  const { data: voucherDetails = [], isFetching: isLoadingVoucherDetails, error: voucherDetailsError, } = useQuery({ queryKey: ['voucher-details', detailVoucher?.id], queryFn: () => promotionsApi.voucherDetails(detailVoucher!.id!), enabled: detailVoucher?.id !== undefined, retry: false, refetchOnWindowFocus: true, });
  const { data: customerGroupMembers = [], isFetching: isLoadingCustomerGroupMembers, error: customerGroupMembersError, } = useQuery({ queryKey: ['crm-members', issueGroupId], queryFn: () => crmApi.groupMembers(issueGroupId!), enabled: voucherForCustomers !== null && customerTargetType === 'CUSTOMER_GROUP' && issueGroupId !== undefined, retry: false, });
  const { data: coffees = [] } = useQuery({ queryKey: ['coffees'], queryFn: coreApi.coffees, enabled: data.some(voucher => voucher.voucherScope === 'COFFEE' && Number(voucher.coffeeId) > 0) || (edit !== null && voucherScope === 'COFFEE' && coffeeScopeType === 'PRODUCTS') || (detailVoucher !== null && detailVoucher.voucherScope === 'COFFEE' && Number(detailVoucher.coffeeId) > 0), retry: false, });
  const { data: categories = [] } = useQuery({ queryKey: ['categories'], queryFn: coreApi.categories, enabled: data.some(voucher => voucher.voucherScope === 'COFFEE' && voucher.coffeeScopeType === 'CATEGORIES' && Number(voucher.categoryId) > 0) || (edit !== null && voucherScope === 'COFFEE' && coffeeScopeType === 'CATEGORIES') || (detailVoucher?.voucherScope === 'COFFEE' && detailVoucher.coffeeScopeType === 'CATEGORIES'), retry: false, });
  const saveVoucher = useAction(promotionsApi.saveVoucher, VOUCHER_QUERY_KEYS);
  const issueVoucher = useAction((request: { id: number; body: VoucherIssueRequest }) => promotionsApi.issueVoucher(request.id, request.body), VOUCHER_QUERY_KEYS, 'Đã thêm voucher cho khách hàng');
  const voucherAction = useAction(runVoucherAction, VOUCHER_QUERY_KEYS, 'Thao tác voucher thành công');
  const bundledVoucherIds = useMemo(() => { const ids = new Set<number>(); for (const bundle of voucherBundles) { const items = bundle.voucherBundleItem ?? bundle.voucherBundleItems ?? []; for (const item of items) { const vid = Number(item.voucherId); if (Number.isSafeInteger(vid) && vid > 0) ids.add(vid); } } return ids; }, [voucherBundles]);
  const coffeesById = useMemo(() => new Map<number, Coffee>(coffees.map(coffee => [Number(coffee.id), coffee])), [coffees]);
  const groupCustomerIds = useMemo(() => [...new Set(customerGroupMembers.map(member => member.customerId))], [customerGroupMembers]);
  const customerGroupOptions = CUSTOMER_GROUP_FILTER(customerGroups);
  const selectedGroupId = customerGroupFilter?.startsWith('group:') ? Number(customerGroupFilter.slice(6)) : undefined;
  const filteredVouchers = useMemo( () => data.filter(voucher => { const groupStatus = voucher.customerGroupStatus ?? 'ALL'; const matchesVoucherId = voucherId === undefined || voucher.id === voucherId; const matchesPromotionType = !promotionTypeFilter || (voucher.discountType ?? 'PERCENTAGE') === promotionTypeFilter; const matchesVoucherScope = !voucherScopeFilter || (voucher.voucherScope ?? 'ALL') === voucherScopeFilter; const matchesDateRange = !dateRange || isVoucherValidDuringRange(voucher, dateRange); const matchesCustomerGroup = !customerGroupFilter || (customerGroupFilter === 'ALL' && groupStatus === 'ALL') || (customerGroupFilter === 'CUSTOMER_GROUP' && groupStatus === 'CUSTOMER_GROUP') || (selectedGroupId !== undefined && groupStatus === 'CUSTOMER_GROUP' && voucher.customerGroupId === selectedGroupId); return matchesVoucherId && matchesPromotionType && matchesVoucherScope && matchesCustomerGroup && matchesDateRange; }), [data, voucherId, promotionTypeFilter, voucherScopeFilter, dateRange, customerGroupFilter, selectedGroupId], );
  const voucherSelectOptions = useMemo(() => { const uniqueMap = new Map<number, Voucher>(); for (const voucher of data) { if (voucher.id !== undefined && !uniqueMap.has(voucher.id)) { uniqueMap.set(voucher.id, voucher); } } return Array.from(uniqueMap.values()).map(voucher => ({ value: voucher.id!, searchText: `${voucher.code ?? ''} ${voucher.name ?? ''} #${voucher.id ?? ''}`, label: ( <> {voucher.code} · <span className="a-muted small">{voucher.name}</span> </> ), })); }, [data]);
  const openVoucher = (voucher?: Voucher) => { form.resetFields(); form.setFieldsValue(getVoucherFormValues(voucher)); setEdit(voucher ?? {}); };
  const closeVoucherModal = () => { setEdit(null); form.resetFields(); };
  const openIssueModal = (voucher: Voucher) => { issueForm.resetFields(); issueForm.setFieldsValue({ customerIds: [], customerGroupId: undefined, quantityPerCustomer: 1 }); setCustomerTargetType('CUSTOMERS'); setCustomerSearch(''); setVoucherForCustomers(voucher); };
  const closeIssueModal = () => { setVoucherForCustomers(null); setCustomerTargetType('CUSTOMERS'); setCustomerSearch(''); issueForm.resetFields(); };
  const closeAutoIssueModal = () => { setAutoIssueVoucher(null); autoIssueForm.resetFields(); };
  const toggleAutoActivation = (voucher: Voucher, enabled: boolean) => { if (voucher.id === undefined) return; if (enabled && !dayjs(voucher.startDate).isValid()) { message.error('Voucher phải có ngày bắt đầu để bật kích hoạt tự động'); return; } voucherAction.mutate({ id: voucher.id, op: 'setAutoActivation', enabled }); };
  const toggleAutoIssue = (voucher: Voucher, enabled: boolean) => { if (voucher.id === undefined) return; if (!enabled) { voucherAction.mutate({ id: voucher.id, op: 'setAutoIssue', enabled: false }); return; } if (voucher.customerGroupStatus !== 'CUSTOMER_GROUP' || !voucher.customerGroupId) { message.error('Cần chọn nhóm khách hàng trước khi bật tự động phát'); return; } autoIssueForm.setFieldsValue({ intervalHours: voucher.autoIssueIntervalHours ?? undefined }); setAutoIssueVoucher(voucher); };
  const submitAutoIssue = (values: { intervalHours?: number }) => { const id = autoIssueVoucher?.id; if (id === undefined || values.intervalHours === undefined) return; voucherAction.mutate({ id, op: 'setAutoIssue', enabled: true, intervalHours: values.intervalHours }, { onSuccess: closeAutoIssueModal }); };
  const exportVouchers = async () => { setExporting(true); try { await promotionsApi.exportVouchers({ voucherScope: voucherScopeFilter, discountType: promotionTypeFilter, customerGroupStatus: customerGroupFilter === 'ALL' ? 'ALL' : customerGroupFilter === 'CUSTOMER_GROUP' || selectedGroupId !== undefined ? 'CUSTOMER_GROUP' : undefined, customerGroupId: selectedGroupId, startDate: dateRange?.[0] ? dateRange[0].startOf('day').format('YYYY-MM-DDTHH:mm:ss') : undefined, endDate: dateRange?.[1] ? dateRange[1].endOf('day').format('YYYY-MM-DDTHH:mm:ss') : undefined, }); message.success('Đã xuất danh sách voucher'); } catch (err) { message.error(errorMessage(err)); } finally { setExporting(false); } };
  const columns: TableColumnsType<Voucher> = [
    { title: 'Hình ảnh', width: 100, align: 'center', render: (_, voucher) => { const coffeeId = Number(voucher.coffeeId); const coffee = voucher.voucherScope === 'COFFEE' && Number.isSafeInteger(coffeeId) && coffeeId > 0 ? coffeesById.get(coffeeId) : undefined; const coffeeImage = coffee && photoSrc(coffee.imageId ? `/api/public/images/${coffee.imageId}` : coffee.imageUrl); return coffee ? <Avatar shape="square" size={48} src={coffeeImage} icon={<CoffeeOutlined />} /> : <VoucherScopeIcon voucher={voucher} />; }, },
    { title: 'Mã / Tên voucher', dataIndex: 'code', width: 250, render: (code, voucher) => ( <> <b>{code}</b> <div className="a-muted small">{voucher.name}</div> </> ), },
    { title: 'Hình thức giảm', render: (_, voucher) => { const discount = PROMOTION_TYPE[voucher.discountType ?? 'PERCENTAGE']; return ( <Tag color={discount.color}> {discount.label}: {formatDiscountValue(voucher)} </Tag> ); }, },
    { title: 'Đơn tối thiểu', render: (_, voucher) => `${money(voucher.minOrderValue)} - ${money(voucher.maxOrderValue)}`, },
    { title: 'Nhóm khách hàng', render: (_, voucher) => { const groupStatus = voucher.customerGroupStatus ?? 'ALL'; const group = CUSTOMER_GROUP[groupStatus]; const label = groupStatus === 'CUSTOMER_GROUP' ? voucher.customerGroupName || customerGroups.find(item => item.id === voucher.customerGroupId)?.name || group.label : group.label; return <Tag color={group.color}>{label}</Tag>; }, },
    { title: 'Phạm vi áp dụng', render: (_, voucher) => { const scope = VOUCHER_SCOPE[voucher.voucherScope ?? 'ALL']; const detail = voucher.voucherScope === 'ALL' || voucher.voucherScope === 'FREE_SHIP' ? undefined : resolveScopeDetail(voucher, coffeesById, categories); return ( <Space size={4} wrap> <Tag color={scope.color}>{scope.label}</Tag> {detail && <span className="a-muted small">{detail}</span>} </Space> ); }, },
    { title: 'Thời gian', width: 200, render: (_, voucher) => ( <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}> <div> <span className="a-muted">Bắt đầu: </span> {dayjs(voucher.startDate).isValid() ? dayjs(voucher.startDate).format('DD/MM/YYYY') : '—'} </div> <div> <span className="a-muted">Kết thúc: </span> {dayjs(voucher.endDate).isValid() ? dayjs(voucher.endDate).format('DD/MM/YYYY') : '—'} </div> </div> ), },
    { title: 'Trạng thái', dataIndex: 'status', render: (_, voucher) => { const statusInfo = PROMOTION_STATUS[voucher.status]; return ( <Space direction="vertical" size={4} align="start"> <Tag color={statusInfo.color}>{statusInfo.label}</Tag> {voucher.autoActivationStatus === 'ENABLED' && <Tag color="blue">Tự kích hoạt</Tag>} {voucher.autoIssueEnabled && <Tag color="purple">Tự phát {voucher.autoIssueIntervalHours ?? '—'} giờ</Tag>} </Space> ); }, },
    { title: 'Thao tác', width: 200, render: (_, voucher) => {
        const hasGroup = voucher.customerGroupStatus === 'CUSTOMER_GROUP' && !!voucher.customerGroupId;
        const isInBundle = voucher.id !== undefined && bundledVoucherIds.has(voucher.id);
        const menuItems = [
          ...(voucher.status === 'DRAFT' || voucher.status === 'PAUSED' ? [{ key: 'activeVoucher', label: 'Kích hoạt' }] : []),
          ...(voucher.status === 'ACTIVE' ? [{ key: 'pauseVoucher', label: 'Tạm dừng' }] : []),
          ...(voucher.status === 'ACTIVE' || voucher.status === 'PAUSED' ? [{ key: 'endVoucher', label: 'Kết thúc', danger: true }] : []),
          ...(voucher.status === 'DRAFT' ? [{ key: 'setAutoActivation', label: voucher.autoActivationStatus === 'ENABLED' ? 'Tắt kích hoạt tự động' : 'Kích hoạt tự động' }] : []),
          ...(voucher.status === 'DRAFT' || voucher.status === 'ACTIVE' ? [ { key: 'setAutoIssue', label: voucher.autoIssueEnabled ? 'Tắt tự động phát hành voucher' : 'Tự động phát hành voucher', disabled: !voucher.autoIssueEnabled && !hasGroup, title: !voucher.autoIssueEnabled && !hasGroup ? 'Cần chọn nhóm khách hàng trước khi bật' : undefined, }, ] : []), { key: 'cloneVoucher', label: 'Nhân bản' },
        ];
        return (
          <Space size={5} style={{ display: 'flex', width: '100%', justifyContent: 'flex-end' }}>
            {(voucher.status === 'ACTIVE' || voucher.status === 'DRAFT') && ( <Tooltip title="Thêm khách hàng" placement="top"> <Button type="text" size="small" aria-label="Thêm khách hàng" icon={<UserAddOutlined />} onClick={() => openIssueModal(voucher)} /> </Tooltip> )}
            {(voucher.status === 'DRAFT' || voucher.status === 'PAUSED') && ( <Tooltip title="Sửa voucher" placement="top"> <Button type="text" size="small" aria-label="Sửa voucher" icon={<EditOutlined />} onClick={() => openVoucher(voucher)} /> </Tooltip> )}
            {(voucher.status === 'DRAFT' || voucher.status === 'ACTIVE') && ( <Tooltip title="Tạo nhiệm vụ đổi voucher" placement="top"> <Button type="text" size="small" aria-label="Tạo nhiệm vụ đổi voucher" icon={<GiftOutlined />} /> </Tooltip> )}
            <Tooltip title="Xem chi tiết" placement="top"> <Button type="text" size="small" aria-label="Xem chi tiết" icon={<EyeOutlined />} onClick={() => setDetailVoucher(voucher)} /> </Tooltip>
            {voucher.status === 'DRAFT' && (isInBundle ? ( <Tooltip title="Voucher đang nằm trong gói voucher, không thể xóa" placement="top"> <Button type="text" danger disabled size="small" aria-label="Không thể xóa voucher trong gói" icon={<DeleteOutlined />} /> </Tooltip> ) : ( <Popconfirm title="Xóa bản nháp voucher?" description={`Xóa "${voucher.name}"? Thao tác này không thể hoàn tác.`} okText="Xóa" cancelText="Hủy" okButtonProps={{ danger: true }} placement="topRight" overlayClassName="voucher-delete-popconfirm" onConfirm={() => { if (voucher.id === undefined) return; voucherAction.mutate( { id: voucher.id, op: 'removeVoucher' }, { onError: err => message.error(errorMessage(err, 'Không thể xóa voucher')), }, ); }}> <Button type="text" danger size="small" aria-label="Xóa bản nháp" icon={<DeleteOutlined />} /> </Popconfirm> ))}
            <Dropdown overlayClassName="promotion-action-menu" trigger={['click']} menu={{
                items: menuItems,
                onClick: ({ key }) => {
                  if (voucher.id === undefined) return;
                  if (key === 'setAutoActivation') return toggleAutoActivation(voucher, voucher.autoActivationStatus !== 'ENABLED');
                  if (key === 'setAutoIssue') return toggleAutoIssue(voucher, !voucher.autoIssueEnabled);
                  if (key === 'activeVoucher' || key === 'pauseVoucher' || key === 'endVoucher' || key === 'cloneVoucher') { const targetVoucherId = voucher.id; voucherAction.mutate( { id: targetVoucherId, op: key }, { onSuccess: () => { const nextStatus = key === 'activeVoucher' ? 'ACTIVE' : key === 'pauseVoucher' ? 'PAUSED' : key === 'endVoucher' ? 'ENDED' : undefined; if (!nextStatus) return; queryClient.setQueryData<Voucher[]>(['vouchers'], current => current?.map(item => (item.id === targetVoucherId ? { ...item, status: nextStatus } : item))); }, }, ); }
                }, }}>
              <Button type="text" size="small" aria-label="Thao tác khác" icon={<MoreOutlined />} />
            </Dropdown> </Space> ); }, }, ];
  const isTableLoading = isLoading || isFetching || saveVoucher.isPending || issueVoucher.isPending || (voucherAction.isPending && voucherAction.variables?.op !== 'removeVoucher');
  const isIssueDisabled = customerTargetType === 'CUSTOMERS' ? Boolean(customerError) || isLoadingCustomers || issueCustomerIds.length === 0 : Boolean(customerGroupsError) || Boolean(customerGroupMembersError) || isLoadingCustomerGroups || isLoadingCustomerGroupMembers || issueGroupId === undefined || groupCustomerIds.length === 0;
  return (
    <ServiceGate module="Khuyến mãi" loading={isLoading} error={error}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 16 }}>
        <Space wrap style={{ flex: '1 1 auto' }}>
          <Select allowClear showSearch placeholder="Tìm mã Voucher ...." popupClassName="promotion-dropdown" style={{ width: 300 }} prefix={<SearchOutlined />} value={voucherId} loading={isFetching} filterOption={(input, option) => { const keyword = normalizeSearchText(input); return !keyword || normalizeSearchText(option?.searchText).includes(keyword); }} onChange={value => { setVoucherId(value); setPage(0); }} options={voucherSelectOptions} />
          <Select allowClear style={{ width: 225 }} aria-label="Lọc hình thức giảm" placeholder="Hình thức giảm" popupClassName="promotion-dropdown" value={promotionTypeFilter} options={PROMOTION_TYPE_FILTER} onChange={setPromotionTypeFilter} />
          <Select allowClear style={{ width: 225 }} aria-label="Lọc nhóm khách hàng" placeholder="Nhóm khách hàng" popupClassName="promotion-dropdown" value={customerGroupFilter} options={customerGroupOptions} onChange={setCustomerGroupFilter} onOpenChange={setCustomerGroupFilterOpen} />
          <Select allowClear style={{ width: 225 }} aria-label="Lọc phạm vi áp dụng" placeholder="Phạm vi áp dụng" popupClassName="promotion-dropdown" value={voucherScopeFilter} options={VOUCHER_SCOPE_FILTER} onChange={setVoucherScopeFilter} />
          <DatePicker.RangePicker allowClear format="DD/MM/YYYY" placeholder={['Từ ngày', 'Đến ngày']} value={dateRange} onChange={value => setDateRange(value?.[0] && value[1] ? [value[0], value[1]] : null)} />
        </Space>
        <Space> <Button icon={<DownloadOutlined />} loading={exporting} onClick={exportVouchers}> Xuất Excel </Button> <Button type="primary" icon={<PlusOutlined />} onClick={() => openVoucher()}> Thêm voucher </Button> </Space>
      </div>
      <Table<Voucher> className="promotion-table" rowKey="id" dataSource={filteredVouchers} loading={isTableLoading} locale={{ emptyText: 'Chưa có chương trình phiếu giảm giá' }} columns={columns} pagination={{ size: 'small' }} />
      <Modal open={edit !== null} title={edit?.id ? 'Sửa voucher' : 'Thêm voucher'} footer={null} width={820} className="voucher-form-modal" destroyOnHidden onCancel={closeVoucherModal}>
        <Form form={form} layout="vertical" className="voucher-form" onFinish={values => { const voucherPayload = buildVoucherPayload(values, edit?.id); saveVoucher.mutate(voucherPayload, { onSuccess: async savedVoucher => { queryClient.setQueryData<Voucher[]>(['vouchers'], current => updateVoucherList(current, voucherPayload, savedVoucher)); await queryClient.invalidateQueries({ queryKey: ['vouchers'], exact: true }); closeVoucherModal(); }, }); }}>
          <div className="voucher-form-grid"> <Form.Item name="code" label="Mã voucher"> <Input placeholder="VD: VC_001" maxLength={50} disabled={!!edit?.id} /> </Form.Item> <Form.Item name="name" label="Tên voucher" rules={[{ required: true, message: 'Nhập tên voucher' }, { max: 150 }]}> <Input placeholder="Tên chương trình" maxLength={150} /> </Form.Item> </div>
          <Form.Item name="discountType" label="Hình thức giảm" rules={[{ required: true }]}> <Segmented block options={[ { value: 'PERCENTAGE', label: 'Giảm theo phần trăm' }, { value: 'FIXED_AMOUNT', label: 'Giảm số tiền cố định' }, ]} /> </Form.Item>
          <div className="voucher-form-grid">
            <Form.Item name="discountValue" label={discountType === 'PERCENTAGE' ? 'Phần trăm giảm' : 'Số tiền giảm'} rules={[{ required: true, message: 'Nhập giá trị giảm' }]}> {discountType === 'PERCENTAGE' ? <InputNumber min={1} max={100} addonAfter="%" style={{ width: '100%' }} /> : <MoneyInput min={1} />} </Form.Item>
            <Form.Item name="validDays" label="Hạn dùng (ngày)" rules={[ { required: true, message: 'Nhập hạn dùng' }, { type: 'number', min: 1 }, ]}> <InputNumber min={1} style={{ width: '100%' }} /> </Form.Item>
            <Form.Item name="minOrderValue" label="Đơn tối thiểu"> <MoneyInput min={0} /> </Form.Item>
            <Form.Item name="maxOrderValue" label="Đơn tối đa"> <MoneyInput min={0} /> </Form.Item>
            <Form.Item name="maxQuantity" label="Số lượt dùng tối đa" rules={[{ required: true, message: 'Nhập số lượt tối đa' }]}> <InputNumber min={1} style={{ width: '100%' }} /> </Form.Item>
            <Form.Item name="dates" label="Thời gian áp dụng" rules={[ { required: true, message: 'Chọn thời gian áp dụng' }, { validator: (_, value: [Dayjs, Dayjs] | undefined) => { if (!value?.[0] || !value?.[1]) return Promise.resolve(); if (value[1].isBefore(value[0], 'day')) { return Promise.reject(new Error('Ngày kết thúc phải bằng hoặc sau ngày bắt đầu')); } return Promise.resolve(); }, }, ]}> <DatePicker.RangePicker format="DD/MM/YYYY" style={{ width: '100%' }} /> </Form.Item> </div>
          <div className="voucher-form-grid">
            <Form.Item name="customerGroupStatus" label="Đối tượng khách hàng" rules={[ { required: true }, { validator: (_, value) => (autoIssueEnabled && value !== 'CUSTOMER_GROUP' ? Promise.reject(new Error('Tự động phát voucher yêu cầu chọn nhóm khách hàng')) : Promise.resolve()), }, ]}> <Select options={Object.keys(CUSTOMER_GROUP).map(value => ({ value, label: CUSTOMER_GROUP[value as keyof typeof CUSTOMER_GROUP].label }))} /> </Form.Item>
            {customerGroupStatus === 'CUSTOMER_GROUP' && ( <Form.Item name="customerGroupId" label="Nhóm khách hàng" rules={[{ required: true, message: 'Chọn nhóm khách hàng' }]}> <Select options={customerGroups.map(group => ({ value: group.id, label: group.name }))} /> </Form.Item> )}
            <Form.Item name="voucherScope" label="Phạm vi áp dụng" rules={[{ required: true }]}> <Select options={VOUCHER_SCOPE_FILTER} /> </Form.Item> </div>
          {voucherScope === 'COFFEE' && ( <div className="voucher-form-grid"> <Form.Item name="coffeeScopeType" label="Loại phạm vi sản phẩm" rules={[{ required: true }]}> <Select options={[ { value: 'PRODUCTS', label: 'Sản phẩm cụ thể' }, { value: 'CATEGORIES', label: 'Danh mục' }, ]} /> </Form.Item> {coffeeScopeType === 'PRODUCTS' ? ( <Form.Item name="coffeeId" label="Sản phẩm" rules={[{ required: true, message: 'Chọn sản phẩm' }]}> <Select showSearch optionFilterProp="label" options={coffees.map(coffee => ({ value: coffee.id, label: coffee.name }))} /> </Form.Item> ) : ( <Form.Item name="categoryId" label="Danh mục" rules={[{ required: true, message: 'Chọn danh mục' }]}> <Select showSearch optionFilterProp="label" options={categories.map(category => ({ value: category.id, label: category.name }))} /> </Form.Item> )} </div> )}
          {voucherScope === 'PAYMENT' && ( <div className="voucher-form-grid voucher-form-grid--single"> <Form.Item name="paymentScopeType" label="Phương thức thanh toán" rules={[{ required: true }]}> <Select options={PAYMENT_SCOPE_OPTIONS} /> </Form.Item> </div> )}
          <Divider orientation="left">Tự động vận hành</Divider>
          <div className="voucher-form-grid"> <Form.Item name="autoActivationEnabled" label="Tự kích hoạt khi đến ngày bắt đầu" valuePropName="checked"> <Switch checkedChildren="Bật" unCheckedChildren="Tắt" /> </Form.Item> <Form.Item name="autoIssueEnabled" label="Tự động phát voucher theo lịch" valuePropName="checked"> <Switch checkedChildren="Bật" unCheckedChildren="Tắt" /> </Form.Item> {autoIssueEnabled && ( <Form.Item name="autoIssueIntervalHours" label="Khoảng cách giữa hai lần phát" rules={AUTO_ISSUE_INTERVAL_RULES}> <InputNumber min={0.000000001} max={999999} step={0.5} precision={9} addonAfter="giờ" placeholder="Ví dụ: 2.5" style={{ width: '100%' }} /> </Form.Item> )} </div>
          {autoIssueEnabled && <div className="a-muted small">Voucher sẽ lần lượt phát cho thành viên trong nhóm khách hàng đã chọn khi voucher đang hoạt động.</div>}
          <Button type="primary" htmlType="submit" block loading={saveVoucher.isPending}> Lưu voucher </Button>
        </Form> </Modal>
      <Modal open={autoIssueVoucher !== null} title="Thiết lập tự động phát voucher" footer={null} onCancel={closeAutoIssueModal} destroyOnHidden width={440}>
        <div className="a-muted" style={{ marginBottom: 16 }}> Chọn khoảng cách giữa các lần phát cho thành viên trong nhóm khách hàng. </div>
        <Form form={autoIssueForm} layout="vertical" onFinish={submitAutoIssue}> <Form.Item name="intervalHours" label="Khoảng cách giữa các lần phát" rules={AUTO_ISSUE_INTERVAL_RULES}> <InputNumber min={0.000000001} max={999999} step={0.5} precision={9} addonAfter="giờ" placeholder="Ví dụ: 2.5" style={{ width: '100%' }} /> </Form.Item> <Space style={{ display: 'flex', justifyContent: 'flex-end' }}> <Button onClick={closeAutoIssueModal}>Hủy</Button> <Button type="primary" htmlType="submit" loading={voucherAction.isPending}> Bật tự động phát </Button> </Space> </Form>
      </Modal>
      <Modal open={voucherForCustomers !== null} title="Thêm khách hàng vào voucher" footer={null} onCancel={closeIssueModal} destroyOnHidden>
        <Form form={issueForm} layout="vertical" onFinish={values => {
            const targetVoucherId = voucherForCustomers?.id;
            if (targetVoucherId === undefined) return; const recipientIds = values.customerIds ?? [];
            if (customerTargetType === 'CUSTOMERS' && recipientIds.length === 0) { message.error('Vui lòng chọn ít nhất một khách hàng'); return; }
            if (customerTargetType === 'CUSTOMER_GROUP' && groupCustomerIds.length === 0) { message.error('Nhóm khách hàng hiện không có thành viên hợp lệ'); return; }
            const body: VoucherIssueRequest = customerTargetType === 'CUSTOMER_GROUP' ? { recipientType: 'CUSTOMER_GROUP', customerGroupId: values.customerGroupId, quantityPerCustomer: values.quantityPerCustomer } : { recipientType: 'CUSTOMERS', customerIds: recipientIds, quantityPerCustomer: values.quantityPerCustomer };
            issueVoucher.mutate({ id: targetVoucherId, body }, { onSuccess: closeIssueModal }); }}>
          <Form.Item label="Phương thức thêm"> <Segmented block value={customerTargetType} options={[ { value: 'CUSTOMERS', label: 'Theo khách hàng' }, { value: 'CUSTOMER_GROUP', label: 'Theo nhóm khách hàng' }, ]} onChange={value => { setCustomerTargetType(value as VoucherRecipientType); issueForm.setFieldsValue({ customerIds: [], customerGroupId: undefined }); }} /> </Form.Item>
          {customerTargetType === 'CUSTOMERS' ? ( <Form.Item name="customerIds" label="Khách hàng" rules={[{ required: true, type: 'array', min: 1, message: 'Chọn ít nhất một khách hàng' }]} help={customerError ? 'Không tải được danh sách khách hàng' : undefined} validateStatus={customerError ? 'error' : undefined}> <Select mode="multiple" showSearch filterOption={false} onSearch={setCustomerSearch} loading={isLoadingCustomers} placeholder="Tìm theo tên hoặc số điện thoại" notFoundContent={customerError ? 'Không tải được khách hàng' : isLoadingCustomers ? 'Đang tải...' : 'Không tìm thấy khách hàng'} options={customers.map(customer => ({ value: customer.id, label: `#${customer.id} · ${customer.fullName || 'Chưa có tên'} · ${customer.phone}`, }))} /> </Form.Item> ) : ( <> <Form.Item name="customerGroupId" label="Nhóm khách hàng" rules={[{ required: true, message: 'Chọn nhóm khách hàng' }]} help={customerGroupsError ? 'Không tải được danh sách nhóm khách hàng' : undefined} validateStatus={customerGroupsError ? 'error' : undefined}> <Select showSearch optionFilterProp="label" loading={isLoadingCustomerGroups} placeholder="Chọn nhóm" options={customerGroups.map(group => ({ value: group.id, label: `${group.name} · ${group.memberCount} khách` }))} /> </Form.Item> {issueGroupId !== undefined && ( <div className="a-muted small" style={{ marginBottom: 12 }}> {customerGroupMembersError ? 'Không tải được thành viên nhóm' : isLoadingCustomerGroupMembers ? 'Đang tải thành viên nhóm...' : `Sẽ phát ${groupCustomerIds.length} khách × ${issueQuantityPerCustomer} = ${groupCustomerIds.length * issueQuantityPerCustomer} voucher. Có thể phát lại cho khách đã nhận; backend sẽ kiểm tra quota còn lại.`} </div> )} </> )}
          <Form.Item name="quantityPerCustomer" label="Số voucher mỗi khách hàng nhận" rules={[ { required: true, message: 'Nhập số voucher mỗi khách nhận' }, { type: 'number', min: 1, message: 'Số lượng phải ít nhất là 1' }, { validator: (_, value) => (Number.isInteger(value) ? Promise.resolve() : Promise.reject(new Error('Số lượng phải là số nguyên'))) }, ]}> <InputNumber min={1} max={2147483647} precision={0} style={{ width: '100%' }} /> </Form.Item>
          <Button type="primary" htmlType="submit" block loading={issueVoucher.isPending} disabled={isIssueDisabled}> {customerTargetType === 'CUSTOMER_GROUP' ? 'Phát voucher cho cả nhóm' : 'Thêm khách hàng đã chọn'} </Button>
        </Form> </Modal>
      <Drawer open={detailVoucher !== null} title="Chi tiết voucher" placement="right" onClose={() => setDetailVoucher(null)} destroyOnHidden width={720}> {detailVoucher && ( <VoucherDetailContent voucher={detailVoucher} coffeesById={coffeesById} categories={categories} voucherDetails={voucherDetails} detailsLoading={isLoadingVoucherDetails} detailsError={voucherDetailsError} onViewUsers={selectedVoucherId => { setDetailVoucher(null); onSelectVoucherDetail?.(selectedVoucherId); }} /> )} </Drawer>
    </ServiceGate>
  );
}
