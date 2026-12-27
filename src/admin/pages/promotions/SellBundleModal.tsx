import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Form, Modal, Select } from 'antd';
import { useAction } from '@/admin/components/useCrud';
import { errorMessage } from '@/api/client';
import { crmApi } from '@/api/crm';
import { promotionsApi, type VoucherBundle } from '@/api/promotions';
import { money } from '@/lib/format';

/** Nhân viên đăng ký gói cho khách; gói có phí thì thu tiền trước, khách không tự đăng ký được. */
export function SellBundleModal({ bundle, onClose }: { bundle: VoucherBundle | null; onClose: () => void }) {
  const [form] = Form.useForm<{ customerId: number }>();
  const [search, setSearch] = useState('');
  const customers = useQuery({ queryKey: ['crm-customer-options', search], queryFn: () => crmApi.customers(search || undefined), enabled: bundle !== null, retry: false });
  const sell = useAction(
    (v: { bundleId: number; customerId: number }) => promotionsApi.registerVoucherBundle(v.bundleId, v.customerId),
    [['voucher-bundles'], ['vouchers'], ['voucher-details'], ['voucher-detail-list']],
    'Đã đăng ký gói cho khách',
  );
  const priced = (bundle?.price ?? 0) > 0;
  const close = () => { setSearch(''); form.resetFields(); onClose(); };

  return (
    <Modal open={bundle !== null} title={`Đăng ký gói cho khách: ${bundle?.name ?? ''}`} footer={null} destroyOnHidden onCancel={close}>
      {priced && <Alert type="warning" showIcon style={{ marginBottom: 16 }} message={`Thu ${money(bundle?.price ?? 0)} của khách trước khi đăng ký`} description="Hệ thống ghi nhận doanh thu gói ngay khi đăng ký, không tạo đơn hàng." />}
      <Form form={form} layout="vertical" onFinish={({ customerId }) => { if (bundle?.id !== undefined) sell.mutate({ bundleId: bundle.id, customerId }, { onSuccess: close }); }}>
        <Form.Item name="customerId" label="Khách hàng" rules={[{ required: true, message: 'Chọn khách hàng' }]}
          help={customers.error ? errorMessage(customers.error, 'Không tải được danh sách khách hàng') : undefined} validateStatus={customers.error ? 'error' : undefined}>
          <Select showSearch filterOption={false} onSearch={setSearch} loading={customers.isFetching} placeholder="Tìm theo tên hoặc số điện thoại"
            options={(customers.data ?? []).map(c => ({ value: c.id, label: `#${c.id} · ${c.fullName || 'Chưa có tên'} · ${c.phone}` }))} />
        </Form.Item>
        <Button type="primary" htmlType="submit" block loading={sell.isPending}>{priced ? 'Đã thu tiền, đăng ký gói' : 'Đăng ký gói'}</Button>
      </Form>
    </Modal>
  );
}
