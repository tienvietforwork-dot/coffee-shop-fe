import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, DatePicker, message, Popconfirm, Select, Space, Table, Tag, Typography } from 'antd';
import type { TableColumnsType, TablePaginationConfig } from 'antd';
import { DownloadOutlined, SearchOutlined } from '@ant-design/icons';
import dayjs, { type Dayjs } from 'dayjs';
import { crmApi } from '@/api/crm';
import { promotionsApi, type Voucher, type VoucherDetail, type VoucherSourceType } from '@/api/promotions';
import { ServiceGate } from '@/admin/components/ServiceGate';
import { useAction } from '@/admin/components/useCrud';
import { CUSTOMER_GROUP_FILTER, VOUCHER_SOURCE_TYPE, VOUCHER_STATUS } from './Promotion';
import { errorMessage } from '@/api/client';
import type { VoucherDetailSelection } from './VouchersPage';
type VoucherDetailRow = VoucherDetail & { voucherDisplay: { code?: string; name?: string }; customerDisplay: { name: string; phone?: string; id: number }; customerGroupDisplay: { label: string; isGroup: boolean }; sourceDisplay: string; validityDisplay: { issuedAt: string; expiresAt: string }; };
type VouchersDetailTabProps = { detailSelection?: VoucherDetailSelection; };
const PAGE_SIZE_OPTIONS = ['10', '20', '50', '100'];
const ALL_PAGE_SIZE = 10000;
const REVOKE_QUERY_KEYS = [['voucher-detail-all'], ['voucher-detail-page'], ['voucher-detail-list'], ['voucher-details'], ['vouchers']];
const VOUCHER_SOURCE_OPTIONS = Object.entries(VOUCHER_SOURCE_TYPE).map(([key, item]) => ({ value: key as VoucherSourceType, label: item.label, }));
function normalizeSearchText(value?: string | number | null): string { return String(value ?? '') .normalize('NFD') .replace(/[\u0300-\u036f]/g, '') .replace(/đ/g, 'd') .replace(/Đ/g, 'D') .toLowerCase() .trim(); }
function formatDate(value?: string): string { return value && dayjs(value).isValid() ? dayjs(value).format('DD/MM/YYYY HH:mm') : '—'; }
function parseGroupId(filter?: string): number | undefined { if (!filter?.startsWith('group:')) return undefined; const parsed = Number(filter.slice(6)); return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined; }
function matchesCustomerGroupFilter( voucher: Voucher | undefined, filter: string | undefined, selectedGroupId: number | undefined, ): boolean { if (!filter) return true; const voucherGroupId = voucher?.customerGroupId !== undefined && voucher?.customerGroupId !== null ? Number(voucher.customerGroupId) : undefined; const groupStatus = voucher?.customerGroupStatus ?? (voucherGroupId !== undefined ? 'CUSTOMER_GROUP' : 'ALL'); if (filter === 'ALL') return groupStatus === 'ALL'; if (filter === 'CUSTOMER_GROUP') return groupStatus === 'CUSTOMER_GROUP'; if (selectedGroupId !== undefined) return voucherGroupId === selectedGroupId; return false; }
function buildDetailRows( content: VoucherDetail[], vouchers: Voucher[], groups: ReadonlyArray<{ id: number; name: string }>, ): VoucherDetailRow[] {
  return content.map(detail => {
    const sourceVoucher = vouchers.find(voucher => voucher.id !== undefined && Number(voucher.id) === Number(detail.voucherId));
    const isGroup = sourceVoucher?.customerGroupStatus === 'CUSTOMER_GROUP' || (sourceVoucher?.customerGroupId !== undefined && sourceVoucher?.customerGroupId !== null);
    const customerGroupName = sourceVoucher?.customerGroupName || groups.find(group => Number(group.id) === Number(sourceVoucher?.customerGroupId))?.name;
    return {
      ...detail, voucherDisplay: { code: detail.voucherCode ?? sourceVoucher?.code, name: detail.voucherName ?? sourceVoucher?.name, },
      customerDisplay: { name: detail.customerName, phone: detail.customerPhone, id: detail.customerId, },
      customerGroupDisplay: { label: sourceVoucher ? isGroup ? customerGroupName || (sourceVoucher.customerGroupId ? `#${sourceVoucher.customerGroupId}` : 'Nhóm khách hàng') : 'Tất cả khách hàng' : '—', isGroup, },
      sourceDisplay: detail.voucherSourceType ? (VOUCHER_SOURCE_TYPE[detail.voucherSourceType]?.label ?? detail.voucherSourceType) : detail.voucherTemplateId > 0 ? VOUCHER_SOURCE_TYPE.REDEEMED.label : '—',
      validityDisplay: { issuedAt: detail.issuedAt, expiresAt: detail.expiresAt, },
    }; }); }
function renderVoucherDisplay(detail: VoucherDetailRow) { return ( <Space direction="vertical" size={0}> <Typography.Text strong>{detail.voucherDisplay.code || '—'}</Typography.Text> <Typography.Text type="secondary" style={{ fontSize: 12 }}> {detail.voucherDisplay.name || '—'} </Typography.Text> </Space> ); }
function renderCustomerDisplay(detail: VoucherDetailRow) { return ( <Space direction="vertical" size={0}> <Typography.Text>{detail.customerDisplay.name || '—'}</Typography.Text> <Typography.Text type="secondary"> {detail.customerDisplay.phone || '—'} {detail.customerDisplay.id ? ` · #${detail.customerDisplay.id}` : ''} </Typography.Text> </Space> ); }
function renderCustomerGroupDisplay(detail: VoucherDetailRow) { const { label, isGroup } = detail.customerGroupDisplay; return <Tag color={isGroup ? 'purple' : 'blue'}>{label}</Tag>; }
function renderSourceDisplay(detail: VoucherDetailRow) { const config = detail.voucherSourceType ? VOUCHER_SOURCE_TYPE[detail.voucherSourceType] : undefined; return config ? <Tag color={config.color}>{config.label}</Tag> : <Tag>{detail.sourceDisplay ?? '-'}</Tag>; }
function renderValidityDisplay(detail: VoucherDetailRow) { return ( <Space direction="vertical" size={0}> <Typography.Text> <Typography.Text type="secondary">Phát hành: </Typography.Text> {formatDate(detail.validityDisplay.issuedAt)} </Typography.Text> <Typography.Text> <Typography.Text type="secondary">Hết hạn: </Typography.Text> {formatDate(detail.validityDisplay.expiresAt)} </Typography.Text> </Space> ); }
export default function VouchersDetailTab({ detailSelection }: VouchersDetailTabProps) {
  const queryClient = useQueryClient();
  const [voucherId, setVoucherId] = useState<number | undefined>(detailSelection?.voucherId);
  const [customerId, setCustomerId] = useState<number>();
  const [customerGroupFilter, setCustomerGroupFilter] = useState<string>();
  const [voucherSourceTypeFilter, setVoucherSourceTypeFilter] = useState<VoucherSourceType>();
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs] | null>(null);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [exporting, setExporting] = useState(false);
  const [revokingId, setRevokingId] = useState<number | null>(null);
  const detailsQuery = useQuery({ queryKey: ['voucher-detail-all', voucherId], queryFn: () => promotionsApi.voucherDetailsPage({ voucherId, page: 0, size: ALL_PAGE_SIZE, sort: 'issuedAt,desc' }), retry: false, placeholderData: previousData => previousData, });
  const vouchersQuery = useQuery({ queryKey: ['vouchers'], queryFn: promotionsApi.vouchers, retry: false, });
  const vouchers = vouchersQuery.data ?? [];
  const groups = useMemo(() => [], []);
  const customerGroupsQuery = useQuery({ queryKey: ['crm-groups'], queryFn: crmApi.groups, enabled: Boolean(customerGroupFilter) || vouchers.some(voucher => voucher.customerGroupStatus === 'CUSTOMER_GROUP' && !!voucher.customerGroupId && !voucher.customerGroupName), retry: false, });
  const revokeAction = useAction(promotionsApi.revokeVoucher, REVOKE_QUERY_KEYS, 'Thu hồi voucher thành công');
  useEffect(() => { if (!detailSelection) return; setVoucherId(detailSelection.voucherId); setCustomerId(undefined); setCustomerGroupFilter(undefined); setVoucherSourceTypeFilter(undefined); setDateRange(null); setPage(0); }, [detailSelection?.voucherId, detailSelection?.nonce]);
  const customerGroups = customerGroupsQuery.data ?? groups;
  const selectedGroupId = useMemo(() => parseGroupId(customerGroupFilter), [customerGroupFilter]);
  const customerGroupOptions = useMemo(() => CUSTOMER_GROUP_FILTER(customerGroups), [customerGroups]);
  const voucherById = useMemo(() => { const map = new Map<number, Voucher>(); for (const voucher of vouchers) { if (voucher.id !== undefined) map.set(Number(voucher.id), voucher); } return map; }, [vouchers]);
  const voucherOptions = useMemo( () => vouchers .filter(voucher => voucher.id !== undefined) .map(voucher => ({ value: voucher.id!, searchText: `${voucher.code ?? ''} ${voucher.name ?? ''}`, label: ( <> {voucher.code} · <span className="a-muted small">{voucher.name}</span> </> ), })), [vouchers], );
  const details = useMemo( () => buildDetailRows(detailsQuery.data?.content ?? [], vouchers, customerGroups), [detailsQuery.data?.content, vouchers, customerGroups], );
  const customerOptions = useMemo(() => { const map = new Map<number, { value: number; searchText: string; label: ReactNode }>(); for (const item of details) { if (item.customerId && !map.has(item.customerId)) { const displayName = item.customerName || `Khách #${item.customerId}`; const phone = item.customerPhone || ''; map.set(item.customerId, { value: item.customerId, searchText: `${displayName} ${phone} #${item.customerId}`, label: ( <> {displayName} {phone ? ` · ${phone}` : ''} <span className="a-muted small">#{item.customerId}</span> </> ), }); } } return Array.from(map.values()); }, [details]);
  const filteredDetails = useMemo( () => details.filter(detail => {
        if (voucherId !== undefined && Number(detail.voucherId) !== Number(voucherId)) return false;
        if (customerId !== undefined && Number(detail.customerId) !== Number(customerId)) return false;
        if (voucherSourceTypeFilter && detail.voucherSourceType !== voucherSourceTypeFilter) return false;
        if (!matchesCustomerGroupFilter(voucherById.get(Number(detail.voucherId)), customerGroupFilter, selectedGroupId)) { return false; }
        if (dateRange?.[0] && dateRange?.[1]) { const issuedAt = dayjs(detail.issuedAt); if (!issuedAt.isValid() || issuedAt.isBefore(dateRange[0].startOf('day')) || issuedAt.isAfter(dateRange[1].endOf('day'))) { return false; } }
        return true; }), [details, voucherId, customerId, voucherSourceTypeFilter, customerGroupFilter, selectedGroupId, dateRange, voucherById], );
  const totalFiltered = filteredDetails.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  useEffect(() => { if (detailsQuery.isFetching) return; if (totalFiltered === 0 && page !== 0) { setPage(0); } else if (totalFiltered > 0 && page > totalPages - 1) { setPage(totalPages - 1); } }, [detailsQuery.isFetching, totalFiltered, totalPages, page]);
  const pagedDetails = useMemo(() => { const start = page * pageSize; return filteredDetails.slice(start, start + pageSize); }, [filteredDetails, page, pageSize]);
  const handlePageChange = (nextPage: number, nextPageSize?: number) => { const resolvedSize = nextPageSize && nextPageSize > 0 ? nextPageSize : pageSize; if (resolvedSize !== pageSize) { setPageSize(resolvedSize); setPage(0); return; } setPage(Math.max(0, nextPage - 1)); };
  const handlePageSizeChange = (_current: number, nextSize: number) => { if (nextSize > 0) { setPageSize(nextSize); setPage(0); } };
  const scheduleVoucherDetailRefresh = (delayMs = 500) => { window.setTimeout(() => { for (const key of REVOKE_QUERY_KEYS) { void queryClient.invalidateQueries({ queryKey: key }); } }, delayMs); };
  const handleRevokeSingle = async (detailId: number) => { setRevokingId(detailId); try { await revokeAction.mutateAsync(detailId); queryClient.setQueryData<typeof detailsQuery.data>(['voucher-detail-all', voucherId], current => current ? { ...current, content: current.content.map(item => (item.id === detailId ? { ...item, status: 'REVOKED' } : item)) } : current, ); scheduleVoucherDetailRefresh(500); } catch (err) { message.error(errorMessage(err)); } finally { setRevokingId(null); } };
  const exportVoucherDetails = async () => { setExporting(true); try { await promotionsApi.exportVoucherDetails({ voucherId, customerId, voucherSourceType: voucherSourceTypeFilter, customerGroupStatus: customerGroupFilter === 'ALL' ? 'ALL' : customerGroupFilter === 'CUSTOMER_GROUP' || selectedGroupId !== undefined ? 'CUSTOMER_GROUP' : undefined, customerGroupId: selectedGroupId, startDate: dateRange?.[0] ? dateRange[0].startOf('day').format('YYYY-MM-DDTHH:mm:ss') : undefined, endDate: dateRange?.[1] ? dateRange[1].endOf('day').format('YYYY-MM-DDTHH:mm:ss') : undefined, }); message.success('Đã xuất danh sách chi tiết voucher'); } catch (err) { message.error(errorMessage(err)); } finally { setExporting(false); } };
  const columns: TableColumnsType<VoucherDetailRow> = [
    { title: 'Voucher', dataIndex: 'voucherDisplay', key: 'voucherDisplay', render: (_, detail) => renderVoucherDisplay(detail) },
    { title: 'Mã phát hành', dataIndex: 'code', key: 'code', render: (code: string) => code || '—' },
    { title: 'Khách hàng', dataIndex: 'customerDisplay', key: 'customer', render: (_, detail) => renderCustomerDisplay(detail) },
    { title: 'Nhóm khách hàng', dataIndex: 'customerGroupDisplay', key: 'customerGroupDisplay', render: (_, detail) => renderCustomerGroupDisplay(detail) },
    { title: 'Lấy từ', dataIndex: 'sourceDisplay', key: 'sourceDisplay', render: (_, detail) => renderSourceDisplay(detail) },
    { title: 'Thời hạn', dataIndex: 'validityDisplay', key: 'validityDisplay', render: (_, detail) => renderValidityDisplay(detail) },
    { title: 'Trạng thái', dataIndex: 'status', key: 'status', render: (status: VoucherDetail['status'], detail) => { const statusInfo = VOUCHER_STATUS[status]; return ( <Space size={4} wrap> <Tag color={statusInfo?.color}>{statusInfo?.label || status}</Tag> {status === 'USED' && detail.orderCode && <Typography.Text type="secondary">HĐ: {detail.orderCode}</Typography.Text>} </Space> ); }, },
    { title: 'Thao tác', width: 100, render: (_, detail) => detail.status === 'ISSUED' && ( <Popconfirm title="Thu hồi voucher?" description={`Thu hồi mã "${detail.code}"? Thao tác này không thể hoàn tác.`} okText="Thu hồi" cancelText="Hủy" okButtonProps={{ danger: true }} placement="topRight" overlayClassName="voucher-revoke-popconfirm" onConfirm={() => detail.id !== undefined && void handleRevokeSingle(detail.id)}> <Button type="text" danger size="small" aria-label="Thu hồi voucher" loading={revokingId === detail.id}> Thu hồi </Button> </Popconfirm> ), },
  ];
  const paginationConfig: TablePaginationConfig = { size: 'small', current: page + 1, pageSize, total: totalFiltered, disabled: detailsQuery.isFetching, showSizeChanger: true, pageSizeOptions: PAGE_SIZE_OPTIONS, showTotal: (total, range) => `${range[0]}–${range[1]} / ${total} lượt phát`, onChange: handlePageChange, onShowSizeChange: handlePageSizeChange, };
  return (
    <ServiceGate loading={vouchersQuery.isLoading || detailsQuery.isLoading} error={vouchersQuery.error || detailsQuery.error} module="Khuyến mãi">
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        <Space style={{ width: '100%', justifyContent: 'space-between' }} wrap>
          <Space wrap>
            <Select allowClear showSearch placeholder="Tìm theo voucher" popupClassName="promotion-dropdown" style={{ width: 300 }} prefix={<SearchOutlined />} value={voucherId} loading={vouchersQuery.isFetching} filterOption={(input, option) => normalizeSearchText(option?.searchText).includes(normalizeSearchText(input))} options={voucherOptions} onChange={value => { setVoucherId(value); setPage(0); }} />
            <Select allowClear showSearch placeholder="Tìm theo khách hàng" popupClassName="promotion-dropdown" style={{ width: 225 }} prefix={<SearchOutlined />} value={customerId} loading={detailsQuery.isFetching} filterOption={(input, option) => normalizeSearchText(option?.searchText).includes(normalizeSearchText(input))} options={customerOptions} onChange={value => { setCustomerId(value); setPage(0); }} />
            <Select allowClear style={{ width: 225 }} aria-label="Lọc nhóm khách hàng" placeholder="Nhóm khách hàng" popupClassName="promotion-dropdown" value={customerGroupFilter} loading={customerGroupsQuery.isFetching} options={customerGroupOptions} onChange={value => { setCustomerGroupFilter(value); setPage(0); }} />
            <Select allowClear style={{ width: 225 }} aria-label="Lọc theo lấy từ" placeholder="Lấy từ" popupClassName="promotion-dropdown" value={voucherSourceTypeFilter} options={VOUCHER_SOURCE_OPTIONS} onChange={value => { setVoucherSourceTypeFilter(value); setPage(0); }} />
            <DatePicker.RangePicker allowClear format="DD/MM/YYYY" placeholder={['Từ ngày', 'Đến ngày']} value={dateRange} onChange={value => { setDateRange(value && value[0] && value[1] ? [value[0], value[1]] : null); setPage(0); }} />
          </Space>
          <Space wrap> <Button icon={<DownloadOutlined />} loading={exporting} onClick={exportVoucherDetails}> Xuất Excel </Button> </Space>
        </Space>
        <Table<VoucherDetailRow> rowKey="id" columns={columns} dataSource={pagedDetails} loading={detailsQuery.isFetching || revokeAction.isPending} scroll={{ x: 1100 }} locale={{ emptyText: 'Chưa có voucher nào được phát hành' }} pagination={paginationConfig} />
      </Space>
    </ServiceGate>
  );
}
