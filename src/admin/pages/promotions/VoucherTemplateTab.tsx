import { useMemo, useState } from 'react';
import { Button, DatePicker, Form, Input, InputNumber, Modal, Popconfirm, Select, Space, Table, Tag, Typography, message } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { CheckCircleOutlined, CopyOutlined, DeleteOutlined, EditOutlined, PlusOutlined, ReloadOutlined, SearchOutlined, StopOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';

import { errorMessage } from '@/api/client';
import { promotionsApi, type VoucherTemplateCustomerType, type VoucherTemplateOrderType, type VoucherTemplatePayload, type VoucherTemplates } from '@/api/promotions';
import { date, money } from '@/lib/format';

const { Text } = Typography;

const STATUS_META: Record<string, { color: string; label: string }> = {
  ACTIVE: { color: 'success', label: 'Đang chạy' },
  DRAFT: { color: 'default', label: 'Nháp' },
  ENDED: { color: 'error', label: 'Đã kết thúc' },
};

const ORDER_TYPE_LABEL: Record<VoucherTemplateOrderType, string> = {
  ALL: 'Mọi đơn hàng',
  COUNT: 'Số đơn hoàn thành',
  AMOUNT: 'Tổng tiền đơn tối thiểu',
  COUNT_AMOUNT: 'Số đơn đạt giá trị tối thiểu',
};

const ELIGIBLE_VOUCHER_STATUSES = new Set(['DRAFT', 'PAUSED']);

type VoucherItem = {
  id?: number;
  code?: string;
  name?: string;
  status?: string;
};

type VoucherTemplateFormValues = {
  name: string;
  voucherId: number;
  customerType: VoucherTemplateCustomerType;
  customerGroupId?: number | null;
  orderType: VoucherTemplateOrderType;
  completedOrderCount?: number | null;
  minOrderAmount?: number | null;
  requiredPoints: number;
  maxQuantity: number;
  dateRange: [dayjs.Dayjs, dayjs.Dayjs];
};

type DateFilterRange = [dayjs.Dayjs | null, dayjs.Dayjs | null] | null;

export function VoucherTemplateTab() {
  const queryClient = useQueryClient();
  const [form] = Form.useForm<VoucherTemplateFormValues>();

  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<DateFilterRange>(null);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<VoucherTemplates | null>(null);

  const customerTypeWatch = Form.useWatch('customerType', form);
  const orderTypeWatch = Form.useWatch('orderType', form) ?? 'ALL';

  const {
    data: templates = [],
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['admin-voucher-templates'],
    queryFn: promotionsApi.listVoucherTemplates,
  });

  const { data: vouchers = [] } = useQuery({
    queryKey: ['admin-vouchers-for-templates'],
    queryFn: () => promotionsApi.vouchers?.() ?? Promise.resolve([]),
    staleTime: 60_000,
    retry: false,
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-voucher-templates'] });
  };

  const saveMutation = useMutation({
    mutationFn: (payload: VoucherTemplatePayload) => (editing ? promotionsApi.updateVoucherTemplate(editing.id, payload) : promotionsApi.createVoucherTemplate(payload)),
    onSuccess: () => {
      message.success(editing ? 'Đã cập nhật mẫu nhiệm vụ voucher' : 'Đã tạo mẫu nhiệm vụ voucher');
      setModalOpen(false);
      setEditing(null);
      form.resetFields();
      invalidate();
    },
    onError: err => message.error(errorMessage(err, 'Không lưu được mẫu nhiệm vụ voucher')),
  });

  const activateMutation = useMutation({
    mutationFn: (id: number) => promotionsApi.activateVoucherTemplate(id),
    onSuccess: () => {
      message.success('Đã kích hoạt mẫu nhiệm vụ voucher');
      invalidate();
    },
    onError: err => message.error(errorMessage(err, 'Không thể kích hoạt mẫu nhiệm vụ voucher')),
  });

  const endMutation = useMutation({
    mutationFn: (id: number) => promotionsApi.endVoucherTemplate(id),
    onSuccess: () => {
      message.success('Đã kết thúc mẫu nhiệm vụ voucher');
      invalidate();
    },
    onError: err => message.error(errorMessage(err, 'Không thể kết thúc mẫu nhiệm vụ voucher')),
  });

  const cloneMutation = useMutation({
    mutationFn: (id: number) => promotionsApi.cloneVoucherTemplate(id),
    onSuccess: () => {
      message.success('Đã nhân bản mẫu nhiệm vụ (trạng thái Nháp)');
      invalidate();
    },
    onError: err => message.error(errorMessage(err, 'Không thể nhân bản mẫu nhiệm vụ')),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => promotionsApi.deleteVoucherTemplate(id),
    onSuccess: () => {
      message.success('Đã xóa mẫu nhiệm vụ voucher');
      invalidate();
    },
    onError: err => message.error(errorMessage(err, 'Không thể xóa mẫu nhiệm vụ voucher')),
  });

  const voucherMetaById = useMemo(() => {
    const map = new Map<number, VoucherItem>();
    for (const v of vouchers) {
      if (v.id != null) map.set(v.id, v);
    }
    return map;
  }, [vouchers]);

  const voucherOptions = useMemo(() => {
    const selectable = vouchers.filter(v => {
      if (v.id == null) return false;
      const status = (v.status ?? '').toUpperCase();
      if (ELIGIBLE_VOUCHER_STATUSES.has(status)) return true;
      return modalOpen && editing?.voucherId === v.id;
    });

    return selectable.map(v => {
      const code = v.code || `VC_${v.id}`;
      const name = v.name || 'Voucher';
      const status = (v.status ?? '').toUpperCase();
      const tagColor = status === 'PAUSED' ? 'warning' : status === 'ACTIVE' ? 'success' : 'default';
      const tagLabel = status === 'PAUSED' ? 'Tạm dừng' : status === 'ACTIVE' ? 'Đang chạy' : 'Nháp';

      return {
        value: v.id!,
        searchText: `${code} ${name} ${status}`.toLowerCase(),
        label: (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              <Text strong>{code}</Text>
              <Text type="secondary"> · {name}</Text>
            </span>
            <Tag color={tagColor} style={{ marginInlineEnd: 0, flexShrink: 0 }}>
              {tagLabel}
            </Tag>
          </div>
        ),
      };
    });
  }, [vouchers, modalOpen, editing?.voucherId]);

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filterStart = dateFilter?.[0] ? dateFilter[0].startOf('day').valueOf() : null;
    const filterEnd = dateFilter?.[1] ? dateFilter[1].endOf('day').valueOf() : null;

    return templates.filter(item => {
      const matchStatus = statusFilter === 'ALL' || (item.status ?? 'DRAFT') === statusFilter;
      const voucherMeta = item.voucherId ? voucherMetaById.get(item.voucherId) : undefined;
      const voucherCode = item.voucherCode ?? voucherMeta?.code ?? '';
      const voucherName = item.voucherName ?? voucherMeta?.name ?? '';
      const matchText = !q || item.name.toLowerCase().includes(q) || voucherCode.toLowerCase().includes(q) || voucherName.toLowerCase().includes(q);

      let matchDate = true;
      if (filterStart != null || filterEnd != null) {
        const itemStart = item.startDate ? dayjs(item.startDate).valueOf() : null;
        const itemEnd = item.endDate ? dayjs(item.endDate).valueOf() : itemStart;
        if (itemStart == null && itemEnd == null) {
          matchDate = false;
        } else {
          const effectiveStart = itemStart ?? itemEnd!;
          const effectiveEnd = itemEnd ?? itemStart!;
          if (filterStart != null && effectiveEnd < filterStart) matchDate = false;
          if (filterEnd != null && effectiveStart > filterEnd) matchDate = false;
        }
      }

      return matchStatus && matchText && matchDate;
    });
  }, [templates, statusFilter, dateFilter, search, voucherMetaById]);

  const handleOrderTypeChange = (nextType: VoucherTemplateOrderType) => {
    if (nextType === 'ALL') {
      form.setFieldsValue({ completedOrderCount: null, minOrderAmount: null });
    } else if (nextType === 'COUNT') {
      form.setFieldsValue({ minOrderAmount: null });
    } else if (nextType === 'AMOUNT') {
      form.setFieldsValue({ completedOrderCount: null });
    }
  };

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({
      customerType: 'ALL',
      orderType: 'ALL',
      completedOrderCount: null,
      minOrderAmount: null,
      requiredPoints: 0,
      maxQuantity: 1,
      dateRange: [dayjs(), dayjs().add(30, 'day')],
    });
    setModalOpen(true);
  };

  const openEdit = (record: VoucherTemplates) => {
    setEditing(record);
    form.setFieldsValue({
      name: record.name,
      voucherId: record.voucherId ?? undefined,
      customerType: record.customerType ?? 'ALL',
      customerGroupId: record.customerGroupId ?? null,
      orderType: record.orderType ?? 'ALL',
      completedOrderCount: record.completedOrderCount ?? null,
      minOrderAmount: record.minOrderAmount ?? null,
      requiredPoints: record.requiredPoints ?? 0,
      maxQuantity: record.maxQuantity ?? 1,
      dateRange: [record.startDate ? dayjs(record.startDate) : dayjs(), record.endDate ? dayjs(record.endDate) : dayjs().add(30, 'day')],
    });
    setModalOpen(true);
  };

  const handleSubmit = async () => {
    const values = await form.validateFields();
    const [start, end] = values.dateRange;

    const payload: VoucherTemplatePayload = {
      name: values.name.trim(),
      voucherId: values.voucherId,
      customerType: values.customerType,
      customerGroupId: values.customerType === 'CUSTOMER_GROUP' ? (values.customerGroupId ?? null) : null,
      orderType: values.orderType,
      completedOrderCount: values.orderType === 'COUNT' || values.orderType === 'COUNT_AMOUNT' ? (values.completedOrderCount ?? 1) : null,
      minOrderAmount: values.orderType === 'AMOUNT' || values.orderType === 'COUNT_AMOUNT' ? (values.minOrderAmount ?? 0) : null,
      requiredPoints: values.requiredPoints ?? 0,
      maxQuantity: values.maxQuantity ?? 1,
      startDate: start.toISOString(),
      endDate: end.toISOString(),
    };

    saveMutation.mutate(payload);
  };

  const amountLabel = orderTypeWatch === 'COUNT_AMOUNT' ? 'Giá trị của mỗi đơn tối thiểu (VNĐ)' : 'Tổng giá trị các đơn (VNĐ)';

  const columns: ColumnsType<VoucherTemplates> = [
    {
      title: 'Nhiệm vụ voucher',
      dataIndex: 'name',
      key: 'name',
      render: (name, record) => {
        const meta = record.voucherId ? voucherMetaById.get(record.voucherId) : undefined;
        const code = record.voucherCode ?? meta?.code;
        const voucherName = record.voucherName ?? meta?.name;
        const voucherStatus = record.voucherStatus ?? meta?.status;

        return (
          <div>
            <Text strong>{name}</Text>
            <div style={{ fontSize: 12, color: '#817268' }}>
              {code ? `${code} · ` : ''}
              {voucherName ?? (record.voucherId ? `Voucher #${record.voucherId}` : 'Chưa gắn voucher')}
              {voucherStatus && voucherStatus !== 'ACTIVE' && (
                <Tag color="warning" style={{ marginLeft: 6 }}>
                  Voucher: {voucherStatus}
                </Tag>
              )}
            </div>
          </div>
        );
      },
    },
    {
      title: 'Đối tượng',
      key: 'customerType',
      width: 150,
      render: (_, record) => (record.customerType === 'CUSTOMER_GROUP' ? <Tag color="gold">{record.customerGroupName || `Nhóm #${record.customerGroupId}`}</Tag> : <Tag>Tất cả khách</Tag>),
    },
    {
      title: 'Điều kiện đơn',
      dataIndex: 'orderType',
      key: 'orderType',
      width: 195,
      render: (type: VoucherTemplateOrderType, record) => (
        <div>
          <div>{ORDER_TYPE_LABEL[type] ?? type}</div>
          {record.completedOrderCount != null && <small style={{ color: '#817268' }}>Số đơn: {record.completedOrderCount}</small>}
          {record.minOrderAmount != null && (
            <small style={{ color: '#817268', display: 'block' }}>
              {type === 'COUNT_AMOUNT' ? 'Mỗi đơn tối thiểu: ' : 'Tổng tối thiểu: '}
              {money(record.minOrderAmount)}
            </small>
          )}
        </div>
      ),
    },
    {
      title: 'Điểm / Lượt đổi',
      key: 'quota',
      width: 145,
      render: (_, record) => (
        <div>
          <div>{record.requiredPoints ?? 0} điểm</div>
          <small style={{ color: '#817268' }}>
            Đã đổi: {record.redeemedQuantity ?? 0}
            {record.maxQuantity ? ` / ${record.maxQuantity}` : ''}
          </small>
        </div>
      ),
    },
    {
      title: 'Hiệu lực',
      key: 'period',
      width: 175,
      render: (_, record) => (
        <span style={{ fontSize: 12 }}>
          {record.startDate ? date(record.startDate) : '—'} → {record.endDate ? date(record.endDate) : '—'}
        </span>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      width: 125,
      render: (status: string | undefined) => {
        const meta = STATUS_META[status ?? 'DRAFT'] ?? { color: 'default', label: status ?? 'DRAFT' };
        return <Tag color={meta.color}>{meta.label}</Tag>;
      },
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 285,
      render: (_, record) => {
        const st = record.status ?? 'DRAFT';
        const voucherStatus = record.voucherStatus ?? (record.voucherId ? voucherMetaById.get(record.voucherId)?.status : undefined);
        const canActivate = st === 'DRAFT' && (!voucherStatus || voucherStatus === 'ACTIVE');

        return (
          <Space size={4} wrap>
            {(st === 'DRAFT' || st === 'PAUSED') && (
              <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(record)}>
                Sửa
              </Button>
            )}

            {st === 'DRAFT' && (
              <Popconfirm
                title="Kích hoạt mẫu nhiệm vụ này?"
                description={voucherStatus && voucherStatus !== 'ACTIVE' ? `Voucher đang ở trạng thái ${voucherStatus}, không thể kích hoạt.` : 'Khách hàng đủ điều kiện sẽ thấy nhiệm vụ ngay.'}
                okText="Kích hoạt"
                cancelText="Hủy"
                disabled={!canActivate}
                onConfirm={() => activateMutation.mutate(record.id)}>
                <Button size="small" type="primary" icon={<CheckCircleOutlined />} disabled={!canActivate} loading={activateMutation.isPending}>
                  Kích hoạt
                </Button>
              </Popconfirm>
            )}

            {st === 'ACTIVE' && (
              <Popconfirm title="Kết thúc mẫu nhiệm vụ này?" okText="Kết thúc" cancelText="Hủy" onConfirm={() => endMutation.mutate(record.id)}>
                <Button size="small" danger icon={<StopOutlined />} loading={endMutation.isPending}>
                  Kết thúc
                </Button>
              </Popconfirm>
            )}

            <Button size="small" icon={<CopyOutlined />} loading={cloneMutation.isPending} onClick={() => cloneMutation.mutate(record.id)}>
              Nhân bản
            </Button>

            {st === 'DRAFT' && (
              <Popconfirm title="Xóa bản nháp này?" okText="Xóa" cancelText="Hủy" onConfirm={() => deleteMutation.mutate(record.id)}>
                <Button size="small" danger type="text" icon={<DeleteOutlined />}>
                  Xóa bản nháp
                </Button>
              </Popconfirm>
            )}
          </Space>
        );
      },
    },
  ];

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
        <Space wrap>
          <Input.Search allowClear placeholder="Tìm tên nhiệm vụ hoặc mã voucher..." value={search} onChange={e => setSearch(e.target.value)} style={{ width: 260 }} />
          <Select
            value={statusFilter}
            onChange={setStatusFilter}
            style={{ width: 170 }}
            options={[
              { value: 'ALL', label: 'Tất cả trạng thái' },
              { value: 'ACTIVE', label: 'Đang chạy' },
              { value: 'DRAFT', label: 'Nháp' },
              { value: 'ENDED', label: 'Đã kết thúc' },
            ]}
          />
          <DatePicker.RangePicker allowClear placeholder={['Từ ngày', 'Đến ngày']} value={dateFilter} onChange={range => setDateFilter(range)} style={{ width: 250 }} />
        </Space>

        <Space>
          <Button icon={<ReloadOutlined />} onClick={() => refetch()}>
            Làm mới
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            Tạo mẫu nhiệm vụ
          </Button>
        </Space>
      </div>

      <Table rowKey="id" loading={isLoading} columns={columns} dataSource={filteredTemplates} pagination={{ size: 'small', pageSize: 10, showSizeChanger: true }} scroll={{ x: 980 }} />

      <Modal
        title={editing ? `Sửa mẫu nhiệm vụ #${editing.id}` : 'Tạo mẫu nhiệm vụ voucher'}
        open={modalOpen}
        onOk={handleSubmit}
        onCancel={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        confirmLoading={saveMutation.isPending}
        destroyOnClose
        width={620}>
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="Tên nhiệm vụ" rules={[{ required: true, message: 'Nhập tên nhiệm vụ' }]}>
            <Input placeholder="VD: Hoàn thành 3 đơn nhận voucher 20K" />
          </Form.Item>

          <Space style={{ display: 'flex' }} wrap>
            <Form.Item name="voucherId" label="Voucher" rules={[{ required: true, message: 'Chọn voucher' }]} style={{ flex: 1.5, minWidth: 260 }}>
              <Select
                showSearch
                allowClear
                placeholder="Tìm mã Voucher ...."
                suffixIcon={<SearchOutlined />}
                optionFilterProp="searchText"
                options={voucherOptions}
                filterOption={(input, option) => (option?.searchText ?? '').includes(input.trim().toLowerCase())}
              />
            </Form.Item>

            <Form.Item name="customerType" label="Đối tượng khách" rules={[{ required: true }]} style={{ flex: 1, minWidth: 180 }}>
              <Select
                options={[
                  { value: 'ALL', label: 'Tất cả khách hàng' },
                  { value: 'CUSTOMER_GROUP', label: 'Nhóm khách hàng' },
                ]}
              />
            </Form.Item>
          </Space>

          {customerTypeWatch === 'CUSTOMER_GROUP' && (
            <Form.Item name="customerGroupId" label="ID Nhóm khách hàng" rules={[{ required: true, message: 'Nhập ID nhóm khách hàng' }]}>
              <InputNumber min={1} style={{ width: '100%' }} />
            </Form.Item>
          )}

          <Form.Item name="orderType" label="Điều kiện đơn hàng" rules={[{ required: true }]}>
            <Select
              onChange={handleOrderTypeChange}
              options={[
                { value: 'ALL', label: 'Mọi đơn hàng' },
                { value: 'COUNT', label: 'Số đơn hoàn thành' },
                { value: 'AMOUNT', label: 'Tổng tiền đơn tối thiểu' },
                { value: 'COUNT_AMOUNT', label: 'Số đơn đạt giá trị tối thiểu' },
              ]}
            />
          </Form.Item>

          {(orderTypeWatch === 'COUNT' || orderTypeWatch === 'COUNT_AMOUNT') && (
            <Form.Item name="completedOrderCount" label="Số đơn hoàn thành" rules={[{ required: true, message: 'Nhập số đơn hoàn thành' }]}>
              <InputNumber<number> min={1} style={{ width: '100%' }} />
            </Form.Item>
          )}

          {(orderTypeWatch === 'AMOUNT' || orderTypeWatch === 'COUNT_AMOUNT') && (
            <Form.Item name="minOrderAmount" label={amountLabel} rules={[{ required: true, message: `Nhập ${amountLabel.toLowerCase()}` }]}>
              <InputNumber<number> min={0} step={1000} addonAfter="₫" style={{ width: '100%' }} />
            </Form.Item>
          )}

          <Space style={{ display: 'flex' }} wrap>
            <Form.Item name="requiredPoints" label="Điểm đổi thưởng" rules={[{ required: true, message: 'Nhập điểm đổi thưởng' }]} style={{ flex: 1, minWidth: 180 }}>
              <InputNumber<number> min={0} style={{ width: '100%' }} />
            </Form.Item>

            <Form.Item name="maxQuantity" label="Giới hạn lượt đổi" rules={[{ required: true, message: 'Nhập giới hạn lượt đổi' }]} style={{ flex: 1, minWidth: 180 }}>
              <InputNumber<number> min={1} style={{ width: '100%' }} />
            </Form.Item>
          </Space>

          <Form.Item name="dateRange" label="Thời gian hiệu lực" rules={[{ required: true, message: 'Chọn khoảng thời gian' }]}>
            <DatePicker.RangePicker showTime style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}

export default VoucherTemplateTab;
