import { useEffect, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import dayjs from 'dayjs'
import { App, Alert, Button, Checkbox, Collapse, Empty, Form, Input, List, Rate, Select, Space, Spin, Switch, Tabs, Tag, Typography } from 'antd'
import { accountApi } from '@/api/auth'
import { crmApi, type CustomerPortalFeedback, type CustomerPortalInteraction, type FeedbackReply } from '@/api/crm'
import { crmProgramsApi } from '@/api/crmPrograms'
import { errorMessage } from '@/api/client'
import { useAuthStore } from '@/store/authStore'
import { usePerm, P } from '@/lib/perm'
import { ORDER_STATUS, date, dateTime, money } from '@/lib/format'
import { ChangePasswordModal } from '@/admin/components/ChangePasswordModal'
import { voucherLabel } from '@/lib/voucher'
import { MySubscriptions } from './MySubscriptions'

const VOUCHER: Record<string, { t: string; c: string }> = {
  ISSUED: { t: 'Có thể dùng', c: 'green' }, USED: { t: 'Đã dùng', c: 'default' }, EXPIRED: { t: 'Hết hạn', c: 'default' }, REVOKED: { t: 'Đã thu hồi', c: 'red' },
}
const INTERACTION_CHANNEL: Record<string, string> = { CALL: 'Cuộc gọi', CHAT: 'Trò chuyện', EMAIL: 'Email', IN_STORE: 'Tại quán', NOTE: 'Ghi chú' }
const DATA_RIGHTS_SCOPE: Record<string, string> = {
  PROFILE: 'Thông tin hồ sơ CRM', INTERACTIONS: 'Lịch sử chăm sóc', FEEDBACK: 'Góp ý và phản hồi',
  SURVEYS: 'Khảo sát', CONSENT_HISTORY: 'Lịch sử nhận tin', REFERRALS: 'Giới thiệu bạn bè',
}
const DATA_RIGHTS_FIELD: Record<string, string> = { DATE_OF_BIRTH: 'ngày sinh', GENDER: 'giới tính', DESCRIPTION: 'mô tả hồ sơ' }
const SURVEY_OPTIONS = [
  { value: 'QUALITY', label: 'Chất lượng đồ uống' }, { value: 'SERVICE', label: 'Thái độ phục vụ' },
  { value: 'WAIT_TIME', label: 'Thời gian chờ' }, { value: 'DELIVERY', label: 'Giao hàng' },
  { value: 'PRICE', label: 'Giá cả' }, { value: 'ATMOSPHERE', label: 'Không gian' }, { value: 'OTHER', label: 'Khác' },
]

function NpsScoreInput({ value, onChange }: { value?: number; onChange?: (score: number) => void }) {
  return <>
    <div className="g-survey-nps" role="group" aria-label="Điểm giới thiệu từ 0 đến 10">
      {Array.from({ length: 11 }, (_, score) => <Button key={score} htmlType="button" aria-pressed={value === score} className={value === score ? 'is-selected' : ''} onClick={() => onChange?.(score)}>{score}</Button>)}
    </div>
    <div className="g-survey-nps-hints"><span>0 · Hoàn toàn không giới thiệu</span><span>10 · Chắc chắn giới thiệu</span></div>
  </>
}

/** "Tài khoản của tôi" – khách hàng đã đăng nhập. */
export function AccountPage() {
  const { isAuthenticated, logout } = useAuthStore()
  const { can, hasAdminAccess } = usePerm()
  const qc = useQueryClient()
  const { message } = App.useApp()
  const [pwd, setPwd] = useState(false)
  const [surveyForm] = Form.useForm()
  const [referralClaimForm] = Form.useForm()
  const [dataRightsForm] = Form.useForm()
  const surveyChoices = Form.useWatch('surveyChoices', surveyForm) as string[] | undefined
  const dataRightsType = Form.useWatch('requestType', dataRightsForm) as string | undefined
  const dataRightsField = Form.useWatch('requestField', dataRightsForm) as string | undefined
  const enabled = isAuthenticated && can(P.ACCOUNT)
  const profile = useQuery({ queryKey: ['account'], queryFn: accountApi.profile, enabled })
  const orders = useQuery({ queryKey: ['account-orders'], queryFn: accountApi.orders, enabled })
  const vouchers = useQuery({ queryKey: ['account-vouchers'], queryFn: accountApi.vouchers, enabled })
  const points = useQuery({ queryKey: ['account-points'], queryFn: accountApi.points, enabled })
  const portalFeedbacks = useQuery({ queryKey: ['customer-portal-feedbacks'], queryFn: crmApi.customerPortalFeedbacks, enabled, retry: false })
  const portalInteractions = useQuery({ queryKey: ['customer-portal-interactions'], queryFn: crmApi.customerPortalInteractions, enabled, retry: false })
  const referralInfo = useQuery({ queryKey: ['customer-referral-info'], queryFn: crmApi.customerReferralInfo, enabled, retry: false })
  const myReferrals = useQuery({ queryKey: ['customer-my-referrals'], queryFn: crmApi.myReferrals, enabled, retry: false })
  const notificationPreferences = useQuery({ queryKey: ['customer-notification-preferences'], queryFn: crmProgramsApi.myPreferences, enabled, retry: false })
  const dataRightsRequests = useQuery({ queryKey: ['customer-data-rights-requests'], queryFn: crmApi.myDataRightsRequests, enabled, retry: false })
  const sendSurvey = useMutation({
    mutationFn: (values: any) => crmApi.submitFeedbackSurvey({
      ...values,
      content: [values.content?.trim(), values.otherDetails?.trim() ? `Nội dung khác: ${values.otherDetails.trim()}` : ''].filter(Boolean).join('\n') || `Khảo sát trải nghiệm: hài lòng ${values.satisfactionScore}/5, điểm giới thiệu ${values.recommendationScore}/10.`,
    }),
    onSuccess: () => { surveyForm.resetFields(); message.success('Đã gửi khảo sát; cửa hàng đã ghi nhận ý kiến của bạn'); qc.invalidateQueries({ queryKey: ['customer-portal-feedbacks'] }) },
    onError: (e) => message.error(errorMessage(e)),
  })
  const save = useMutation({
    mutationFn: accountApi.updateProfile,
    onSuccess: (p) => { qc.setQueryData(['account'], p); message.success('Đã lưu') },
    onError: (e) => message.error(errorMessage(e)),
  })
  const claimReferral = useMutation({
    mutationFn: (code: string) => crmApi.claimReferralCode(code),
    onSuccess: () => { referralClaimForm.resetFields(); message.success('Đã ghi nhận mã giới thiệu'); qc.invalidateQueries({ queryKey: ['customer-my-referrals'] }) },
    onError: (error) => message.error(errorMessage(error)),
  })
  const saveNotificationPreference = useMutation({
    mutationFn: ({ channel, consent }: { channel: string; consent: boolean }) => crmProgramsApi.savePreference({ channel, consent }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['customer-notification-preferences'] }); message.success('Đã lưu lựa chọn nhận thông báo') },
    onError: (e) => message.error(errorMessage(e)),
  })
  const submitDataRights = useMutation({
    mutationFn: crmApi.submitDataRightsRequest,
    onSuccess: () => { dataRightsForm.resetFields(); message.success('Đã gửi yêu cầu. Cửa hàng sẽ xem và phản hồi tại mục này.'); qc.invalidateQueries({ queryKey: ['customer-data-rights-requests'] }) },
    onError: (e) => message.error(errorMessage(e)),
  })

  if (!isAuthenticated) return <Navigate to="/" replace />
  if (!can(P.ACCOUNT)) {
    return (
      <div className="g-container g-page g-center">
        <h2>Đây là trang dành cho khách hàng</h2>
        {hasAdminAccess && <Link to="/admin" className="g-cta">Vào hệ thống quản trị</Link>}
      </div>
    )
  }
  const p = profile.data
  const usable = (vouchers.data ?? []).filter((v) => v.status === 'ISSUED')
  const unreadReplies = (portalFeedbacks.data ?? []).reduce((total, feedback) => total + feedback.replies.filter((reply) => reply.senderType === 'STAFF' && !reply.readAt).length, 0)

  return (
    <div className="g-container g-page g-narrow">
      <h1 className="g-page-title">Xin chào{p?.fullName ? `, ${p.fullName}` : ''}</h1>
      <div className="g-stats">
        <div className="g-stat"><span>Điểm tích lũy</span><b>{p?.loyaltyPoints ?? '—'}</b></div>
        <div className="g-stat"><span>Đơn đã đặt</span><b>{p?.orderCount ?? '—'}</b></div>
        <div className="g-stat"><span>Voucher có thể dùng</span><b>{usable.length}</b></div>
      </div>
      <div className="g-panel">
        <Tabs items={[
          {
            key: 'orders', label: 'Đơn hàng', children: orders.data?.length ? (
              <ul className="g-order-list">
                {orders.data.map((o) => (
                  <li key={o.id}>
                    <Link to={`/order/${o.orderCode}`} className="g-order-item g-order-row">
                      <div>
                        <strong>{o.orderCode}</strong>
                        <span className="g-muted">{dateTime(o.orderedAt)} · {o.items.map((x) => `${x.quantity}× ${x.coffeeName}`).join(', ')}</span>
                      </div>
                      <div className="g-order-right">
                        <span className={`g-status g-status-${o.status.toLowerCase()}`}>{ORDER_STATUS[o.status].text}</span>
                        <strong>{money(o.totalAmount)}</strong>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <Empty description="Bạn chưa có đơn nào" />,
          },
          {
            key: 'vouchers', label: `Voucher (${usable.length})`, children: vouchers.data?.length ? (
              <div className="g-vouchers">
                {vouchers.data.map((v) => (
                  <div key={v.id} className={`g-voucher-card ${v.status !== 'ISSUED' ? 'is-off' : ''}`}>
                    <div className="g-voucher-value">{voucherLabel(v)}</div>
                    <div>
                      <code>{v.code}</code> <Tag color={VOUCHER[v.status].c}>{VOUCHER[v.status].t}</Tag>
                      <div className="g-muted small">
                        {v.minOrderValue > 0 ? `Đơn từ ${money(v.minOrderValue)}` : 'Không yêu cầu đơn tối thiểu'}
                        {v.expiresAt && ` · HSD ${date(v.expiresAt)}`}{v.orderCode && ` · dùng cho ${v.orderCode}`}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : <Empty description="Chưa có voucher" />,
          },
          {
            key: 'points', label: 'Điểm tích lũy', children: points.data?.length ? (
              <ul className="g-sum-lines">
                {points.data.map((h) => (
                  <li key={h.id}><span>{h.reason}<small>{dateTime(h.createdAt)}</small></span><b className={h.pointsChange > 0 ? 'g-green' : ''}>{h.pointsChange > 0 ? '+' : ''}{h.pointsChange}</b></li>
                ))}
              </ul>
            ) : <Empty description="Hoàn tất đơn đầu tiên để nhận điểm (1 điểm / 10.000đ)" />,
          },
          {
            key: 'crm-feedbacks', label: <>Phản hồi & trả lời{unreadReplies > 0 && <Tag color="red" style={{ marginInlineStart: 6 }}>{unreadReplies} chưa đọc</Tag>}</>, children: (
              <>
              <div style={{marginTop:20}} />
              {portalFeedbacks.isLoading ? <div className="g-center"><Spin /></div>
                : portalFeedbacks.isError ? <Alert type="error" showIcon message="Chưa tải được phản hồi" description={errorMessage(portalFeedbacks.error)} />
                  : (portalFeedbacks.data?.length ?? 0) === 0 ? <Empty description="Bạn chưa có phản hồi nào" />
                    : <Collapse items={(portalFeedbacks.data ?? []).map((feedback) => ({
                      key: feedback.id,
                      label: <span><b>{feedback.topic || 'Phản hồi của bạn'}</b><span className="g-muted"> · {dateTime(feedback.createdAt)}</span>{feedback.replies.some((r) => r.senderType === 'STAFF' && !r.readAt) && <Tag color="red" style={{ marginInlineStart: 8 }}>Có trả lời mới</Tag>}</span>,
                      children: <CustomerFeedbackThread feedback={feedback} onRead={() => qc.invalidateQueries({ queryKey: ['customer-portal-feedbacks'] })} />,
                    }))} />}
              </>
            ),
          },
          {
            key: 'survey', label: 'Khảo sát trải nghiệm', children: <Form form={surveyForm} className="g-survey" layout="vertical" disabled={sendSurvey.isPending} onFinish={(values) => sendSurvey.mutate(values)}>
              <Alert type="info" showIcon className="g-survey-guide" message="Chia sẻ trải nghiệm của bạn" description="Chấm mức độ hài lòng, chọn điểm giới thiệu quán và những điều bạn muốn góp ý. Các câu hỏi có dấu * là bắt buộc." />
              <Form.Item name="satisfactionScore" label="Bạn hài lòng ở mức nào? (1–5 sao)" rules={[{ required: true, message: 'Vui lòng chọn số sao' }]}>
                <Rate className="g-survey-stars" tooltips={['Rất không hài lòng', 'Không hài lòng', 'Bình thường', 'Hài lòng', 'Rất hài lòng']} />
              </Form.Item>
              <Form.Item name="recommendationScore" label="Bạn có giới thiệu quán cho bạn bè không?" rules={[{ required: true, message: 'Vui lòng chọn một điểm' }]}>
                <NpsScoreInput />
              </Form.Item>
              <Form.Item name="surveyChoices" label="Bạn muốn góp ý về điều gì? (có thể chọn nhiều)">
                <Checkbox.Group className="g-survey-checks" options={SURVEY_OPTIONS} />
              </Form.Item>
              {surveyChoices?.includes('OTHER') && <Form.Item name="otherDetails" label="Mô tả nội dung khác" rules={[{ max: 500, message: 'Tối đa 500 ký tự' }]}><Input maxLength={500} placeholder="Bạn muốn góp ý thêm điều gì?" /></Form.Item>}
              <Form.Item name="content" label="Ý kiến bổ sung (không bắt buộc)" rules={[{ max: 2000, message: 'Tối đa 2.000 ký tự' }]}><Input.TextArea rows={4} maxLength={2000} showCount placeholder="Bạn có góp ý gì để quán phục vụ tốt hơn không?" /></Form.Item>
              <Button type="primary" htmlType="submit" className="g-survey-submit" loading={sendSurvey.isPending}>Gửi khảo sát</Button>
            </Form>,
          },
          {
            key: 'crm-interactions', label: 'Chăm sóc khách hàng', children: (
              portalInteractions.isLoading ? <div className="g-center"><Spin /></div>
                : portalInteractions.isError ? <Alert type="error" showIcon message="Chưa tải được lịch sử chăm sóc" description={errorMessage(portalInteractions.error)} />
                  : (portalInteractions.data?.length ?? 0) === 0 ? <Empty description="Chưa có nội dung chăm sóc được chia sẻ với bạn" />
                    : <List
                      itemLayout="vertical"
                      dataSource={portalInteractions.data ?? []}
                      renderItem={(item) => <CustomerPortalInteractionItem item={item} onRead={() => qc.invalidateQueries({ queryKey: ['customer-portal-interactions'] })} />}
                    />
            ),
          },
          {
            key: 'referrals', label: 'Giới thiệu bạn bè', children: referralInfo.isLoading ? <div className="g-center"><Spin /></div>
              : referralInfo.isError ? <Alert type="error" showIcon message="Chưa tải được chương trình giới thiệu" description={errorMessage(referralInfo.error)} />
                : !referralInfo.data?.active ? <Empty description="Chương trình giới thiệu đang tạm dừng" /> : (
                  <>
                    <Alert type="info" showIcon style={{ marginBottom: 16 }} message={referralInfo.data.programName}
                      description={`Bạn nhận ${referralInfo.data.referrerRewardPoints ?? 0} điểm khi người được giới thiệu hoàn tất đơn đầu tiên; người mới nhận ${referralInfo.data.referredRewardPoints ?? 0} điểm.`} />
                    <div className="g-panel" style={{ marginBottom: 16 }}>
                      <Typography.Text strong>Mã giới thiệu của bạn</Typography.Text>
                      <div className="g-actions" style={{ marginTop: 8 }}>
                        <Input value={referralInfo.data.code} readOnly style={{ maxWidth: 240, fontWeight: 700, letterSpacing: 1 }} />
                        <Button onClick={() => { if (referralInfo.data?.code) navigator.clipboard?.writeText(referralInfo.data.code).then(() => message.success('Đã sao chép mã')).catch(() => message.info(`Mã giới thiệu: ${referralInfo.data?.code}`)) }}>Sao chép mã</Button>
                      </div>
                      {!!referralInfo.data.alternativeCodes?.length && <Typography.Text type="secondary" style={{ display: 'block', marginTop: 8 }}>
                        Mã giới thiệu cũ vẫn sử dụng được: {referralInfo.data.alternativeCodes.join(', ')}
                      </Typography.Text>}
                    </div>
                    <Typography.Title level={5}>Bạn có mã của bạn bè?</Typography.Title>
                    <Form form={referralClaimForm} layout="inline" onFinish={(values: { code: string }) => claimReferral.mutate(values.code.trim())}>
                      <Form.Item name="code" rules={[{ required: true, whitespace: true, message: 'Nhập mã giới thiệu' }]}><Input maxLength={24} placeholder="Nhập mã giới thiệu" style={{ width: 220, textTransform: 'uppercase' }} /></Form.Item>
                      <Button type="primary" htmlType="submit" loading={claimReferral.isPending}>Áp dụng mã</Button>
                    </Form>
                    <Typography.Title level={5} style={{ marginTop: 24 }}>Lịch sử giới thiệu</Typography.Title>
                    {myReferrals.isLoading ? <Spin /> : myReferrals.isError ? <Alert type="error" showIcon message={errorMessage(myReferrals.error)} /> : <List
                      locale={{ emptyText: 'Chưa có lượt giới thiệu nào' }} dataSource={myReferrals.data ?? []}
                      renderItem={(item: any) => <List.Item extra={<Tag color={item.status === 'REWARDED' ? 'green' : item.status === 'PENDING' ? 'orange' : 'default'}>{item.status === 'REWARDED' ? 'Đã trao điểm' : item.status === 'PENDING' ? 'Đang chờ đơn hoàn tất' : 'Không đủ điều kiện'}</Tag>}>
                        {item.referrerName ? `Được giới thiệu bởi ${item.referrerName}` : 'Bạn đã giới thiệu một khách hàng'}
                      </List.Item>}
                    />}
                  </>
                ),
          },
          {
            key: 'notifications', label: 'Nhận thông báo', children: (
              <>
                <Alert type="info" showIcon style={{ marginBottom: 16 }} message="Bạn chọn có thể thay đổi lại bất cứ lúc nào." description="Chỉ những kênh bạn đồng ý mới được dùng cho chương trình chăm sóc CRM." />
                {notificationPreferences.isError ? <Alert type="error" showIcon message="Chưa tải được lựa chọn nhận thông báo" description={errorMessage(notificationPreferences.error)} /> : <List
                  loading={notificationPreferences.isLoading}
                  dataSource={[['EMAIL', 'Email'], ['SMS', 'Tin nhắn SMS'], ['ZALO', 'Tin nhắn Zalo'], ['IN_APP', 'Thông báo trong tài khoản']]}
                  renderItem={([channel, label]) => {
                    const current = notificationPreferences.data?.find((x: any) => x.channel === channel)?.consent === true
                    return <List.Item key={channel} extra={<Switch checked={current} loading={saveNotificationPreference.isPending} onChange={(consent) => saveNotificationPreference.mutate({ channel, consent })} />}>{label}</List.Item>
                  }}
                />}
              </>
            ),
          },
          {
            key: 'data-rights', label: 'Quyền dữ liệu cá nhân', children: (
              <>
                <Alert type="info" showIcon style={{ marginBottom: 16 }} message="Gửi yêu cầu để cửa hàng xem và xử lý"
                  description="Yêu cầu này áp dụng cho hồ sơ CRM. Họ tên và email sửa được ở tab Thông tin; số điện thoại đăng nhập và mật khẩu thuộc phần tài khoản. Thông tin hồ sơ, đơn hàng, điểm, voucher, khảo sát và các nội dung chăm sóc đang có trong tài khoản có thể xem trực tiếp tại các mục tương ứng." />
                <Form className="g-data-rights-form" form={dataRightsForm} layout="vertical" onFinish={(values) => submitDataRights.mutate(values)}>
                  <Form.Item name="requestType" label="Bạn muốn yêu cầu gì?" rules={[{ required: true, message: 'Chọn loại yêu cầu' }]}>
                    <Select placeholder="Chọn loại yêu cầu" onChange={() => dataRightsForm.setFieldsValue({ scopeCodes: [], requestField: undefined, requestedValue: undefined, deleteConfirmed: false })} options={[
                      { value: 'CORRECT', label: 'Yêu cầu sửa dữ liệu' },
                      { value: 'DELETE', label: 'Yêu cầu xóa dữ liệu' },
                    ]} />
                  </Form.Item>
                  {dataRightsType === 'CORRECT' && <>
                    <Form.Item name="requestField" label="Chọn thông tin cần sửa" rules={[{ required: true, message: 'Chọn trường cần sửa' }]}>
                      <Select placeholder="Chọn trường" onChange={() => dataRightsForm.setFieldsValue({ requestedValue: undefined })} options={[
                        { value: 'DATE_OF_BIRTH', label: 'Ngày sinh' }, { value: 'GENDER', label: 'Giới tính' },
                        { value: 'DESCRIPTION', label: 'Mô tả hồ sơ' },
                      ]} />
                    </Form.Item>
                    {dataRightsField === 'GENDER' ? <Form.Item name="requestedValue" label="Giá trị mới" rules={[{ required: true, message: 'Chọn giới tính' }]}>
                      <Select placeholder="Chọn giới tính" options={[{ value: 'MALE', label: 'Nam' }, { value: 'FEMALE', label: 'Nữ' }, { value: 'OTHER', label: 'Khác' }]} />
                    </Form.Item> : dataRightsField === 'DATE_OF_BIRTH' ? <Form.Item name="requestedValue" label="Ngày sinh mới" rules={[{ required: true, message: 'Chọn ngày sinh' }]}>
                      <Input type="date" max={dayjs().format('YYYY-MM-DD')} />
                    </Form.Item> : dataRightsField === 'DESCRIPTION' ? <Form.Item name="requestedValue" label="Mô tả mới" rules={[{ required: true, whitespace: true, message: 'Nhập mô tả mới' }]}>
                      <Input.TextArea rows={2} maxLength={10000} showCount />
                    </Form.Item> : null}
                    <Alert type="info" showIcon message="Cửa hàng sẽ kiểm tra rồi cập nhật hồ sơ CRM" description="Giá trị hiện tại được hệ thống lưu tại lúc bạn gửi yêu cầu để nhân viên đối chiếu." style={{ marginBottom: 16 }} />
                  </>}
                  {dataRightsType === 'DELETE' && <>
                    <Alert type="warning" showIcon style={{ marginBottom: 12 }} message="Yêu cầu này ẩn danh toàn bộ thông tin nhận diện trong hồ sơ CRM"
                      description="Địa chỉ CRM cũng bị ẩn danh và điểm tích lũy được đưa về 0. Mã hồ sơ và liên kết đơn hàng được giữ lại. Tài khoản đăng nhập còn hoạt động phải được xử lý qua luồng tài khoản trước; CRM không tự đóng tài khoản." />
                    <Form.Item name="deleteConfirmed" valuePropName="checked" rules={[{ validator: (_, value) => value ? Promise.resolve() : Promise.reject(new Error('Xác nhận trước khi gửi yêu cầu')) }]}>
                      <Checkbox>Tôi hiểu việc ẩn danh thông tin CRM không thể khôi phục</Checkbox>
                    </Form.Item>
                  </>}
                  {dataRightsType && <Form.Item name="details" label="Ghi chú (không bắt buộc)">
                    <Input.TextArea rows={2} maxLength={2000} showCount placeholder="Bạn có thể ghi thêm nội dung cần cửa hàng lưu ý" />
                  </Form.Item>}
                  <Button type="primary" htmlType="submit" loading={submitDataRights.isPending}>Gửi yêu cầu</Button>
                </Form>
                <Typography.Title level={5} style={{ marginTop: 24 }}>Yêu cầu đã gửi</Typography.Title>
                {dataRightsRequests.isError ? <Alert type="error" showIcon message="Chưa tải được yêu cầu" description={errorMessage(dataRightsRequests.error)} /> : <List
                  className="g-data-rights-list"
                  loading={dataRightsRequests.isLoading}
                  locale={{ emptyText: 'Bạn chưa gửi yêu cầu nào' }}
                  dataSource={dataRightsRequests.data ?? []}
                  renderItem={(item: any) => <List.Item className="g-data-rights-item">
                    <div className="g-data-rights-request">
                      <div className="g-data-rights-request-head">
                        <Typography.Text strong>
                          {{ ACCESS: 'Xem dữ liệu', CORRECT: 'Sửa dữ liệu', DELETE: 'Ẩn danh hồ sơ CRM' }[item.requestType as 'ACCESS' | 'CORRECT' | 'DELETE'] ?? item.requestType}
                        </Typography.Text>
                        <Tag color={item.status === 'COMPLETED' ? 'green' : ['REJECTED', 'PARTIALLY_REJECTED'].includes(item.status) ? 'red' : item.status === 'IN_REVIEW' ? 'blue' : item.status === 'NEED_INFO' ? 'gold' : item.status === 'WAITING_ACCOUNT_CLOSURE' ? 'purple' : 'orange'}>
                          {({ SUBMITTED: 'Đã tiếp nhận', IN_REVIEW: 'Đang xử lý', NEED_INFO: 'Cần bạn bổ sung', WAITING_ACCOUNT_CLOSURE: 'Chờ xử lý tài khoản', COMPLETED: 'Đã hoàn tất', PARTIALLY_REJECTED: 'Chấp nhận một phần', REJECTED: 'Không thể xử lý' } as any)[item.status] ?? item.status}
                        </Tag>
                      </div>
                      <Typography.Text type="secondary" className="g-data-rights-time">Gửi lúc {dateTime(item.requestedAt)}</Typography.Text>
                      {item.requestType === 'ACCESS' && item.scopeCodes && <Typography.Paragraph className="g-data-rights-details">Phạm vi: {item.scopeCodes.split(',').map((x: string) => DATA_RIGHTS_SCOPE[x] ?? x).join(', ')}</Typography.Paragraph>}
                      {item.requestType === 'CORRECT' && item.requestField && <Typography.Paragraph className="g-data-rights-details">Sửa {DATA_RIGHTS_FIELD[item.requestField] ?? item.requestField}: {item.currentValue ?? 'chưa có giá trị'} → {item.requestedValue}</Typography.Paragraph>}
                      {item.requestType === 'DELETE' && <Typography.Paragraph className="g-data-rights-details">Yêu cầu ẩn danh toàn bộ thông tin nhận diện hồ sơ CRM.</Typography.Paragraph>}
                      {item.details && <Typography.Paragraph className="g-data-rights-details">Ghi chú: {item.details}</Typography.Paragraph>}
                      {item.status === 'NEED_INFO' && <Alert className="g-data-rights-response" type="warning" showIcon message="Cửa hàng cần bạn bổ sung" description={item.latestStaffMessage || 'Mở phần trao đổi bên dưới để xem câu hỏi mới nhất.'} />}
                      {['COMPLETED', 'REJECTED', 'PARTIALLY_REJECTED'].includes(item.status) && item.resolutionNote && <Alert className="g-data-rights-response" type={item.status === 'COMPLETED' ? 'success' : 'warning'} showIcon message="Kết luận" description={item.resolutionNote} />}
                      {!['NEED_INFO', 'COMPLETED', 'REJECTED', 'PARTIALLY_REJECTED'].includes(item.status) && <Typography.Text type="secondary">{item.status === 'WAITING_ACCOUNT_CLOSURE' ? 'Cửa hàng đang chờ xử lý tài khoản trước khi tiếp tục.' : 'Cửa hàng đang xem xét yêu cầu.'}</Typography.Text>}
                      {item.status === 'NEED_INFO' ? <CustomerDataRightsConversation requestId={item.id} canReply autoMarkRead /> : <Collapse className="g-data-rights-conversation" size="small" onChange={(key) => {
                        if (key && (Array.isArray(key) ? key.length > 0 : Boolean(key))) crmApi.markMyDataRightsMessagesRead(item.id).then(() => qc.invalidateQueries({ queryKey: ['customer-data-rights-requests'] })).catch(() => {})
                      }} items={[{ key: 'messages', label: <>{item.customerUnreadCount > 0 && <Tag color="blue">{item.customerUnreadCount} tin mới</Tag>}Trao đổi với cửa hàng</>, children: <CustomerDataRightsConversation requestId={item.id} canReply={!['COMPLETED', 'REJECTED', 'PARTIALLY_REJECTED'].includes(item.status)} /> }]} />}
                    </div>
                  </List.Item>}
                />}
              </>
            ),
          },
          {
            key: 'profile', label: 'Thông tin', children: p && (
              <Form layout="vertical" initialValues={p} onFinish={(v) => save.mutate(v)}>
                <Form.Item label="Số điện thoại"><Input value={p.phone} disabled /></Form.Item>
                <Form.Item name="fullName" label="Họ tên"><Input maxLength={100} /></Form.Item>
                <Form.Item name="email" label="Email" rules={[{ type: 'email' }]}><Input /></Form.Item>
                <div className="g-actions" style={{ justifyContent: 'space-between' }}>
                  <span>
                    <button type="button" className="g-btn-ghost" onClick={() => setPwd(true)}>Đổi mật khẩu</button>{' '}
                    <button type="button" className="g-btn-ghost g-danger" onClick={() => { logout(); qc.clear() }}>Đăng xuất</button>
                  </span>
                  <button className="g-cta" type="submit" disabled={save.isPending}>Lưu</button>
                </div>
              </Form>
            ),
          },
          { key: 'subscriptions', label: 'Gói định kỳ', children: <MySubscriptions name={p?.fullName} phone={p?.phone} /> },
        ]} />
      </div>
      <ChangePasswordModal open={pwd} onClose={() => setPwd(false)} />
    </div>
  )
}

function CustomerPortalInteractionItem({ item, onRead }: { item: CustomerPortalInteraction; onRead: () => void }) {
  const { message } = App.useApp()
  const [readAt, setReadAt] = useState(item.customerReadAt)
  const markRead = useMutation({
    mutationFn: () => crmApi.markInteractionRead(item.id),
    onSuccess: (receipt) => { setReadAt(receipt.readAt); onRead() },
    onError: (error) => message.error(errorMessage(error)),
  })
  return <List.Item actions={!readAt ? [<Button key="read" type="link" size="small" loading={markRead.isPending} onClick={() => markRead.mutate()}>Đánh dấu đã đọc</Button>] : []}
    extra={readAt ? <Tag color="green">Đã đọc</Tag> : <Tag color="blue">Chưa đọc</Tag>}>
    <List.Item.Meta title={<>{INTERACTION_CHANNEL[item.channel] ?? item.channel} · {dateTime(item.occurredAt)}</>} description={item.content || 'Nhân viên đã ghi nhận một lần chăm sóc bạn.'} />
    {item.outcome && <Typography.Paragraph>{item.outcome}</Typography.Paragraph>}
  </List.Item>
}

function CustomerFeedbackThread({ feedback, onRead }: { feedback: CustomerPortalFeedback; onRead: () => void }) {
  const [form] = Form.useForm<{ message: string }>()
  const { message } = App.useApp()
  const sendReply = useMutation({
    mutationFn: (values: { message: string }) => crmApi.customerRespondToFeedback(feedback.id, values.message),
    onSuccess: () => {
      form.resetFields()
      message.success('Đã gửi trả lời cho cửa hàng')
      onRead()
    },
    onError: (error) => message.error(errorMessage(error)),
  })

  return (
    <div>
      <Typography.Paragraph>{feedback.content}</Typography.Paragraph>
      {feedback.replies.length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có trao đổi. Bạn có thể gửi tin nhắn cho cửa hàng bên dưới." /> : (
        <List
          header="Trao đổi với cửa hàng"
          dataSource={feedback.replies}
          renderItem={(reply) => reply.senderType === 'CUSTOMER'
            ? <List.Item><List.Item.Meta title={`Bạn · ${dateTime(reply.sentAt)}`} description={reply.message} /></List.Item>
            : <CustomerReply feedbackId={feedback.id} reply={reply} onRead={onRead} />}
        />
      )}
      <Form form={form} layout="vertical" style={{ marginTop: 16 }} onFinish={(values) => sendReply.mutate(values)}>
        <Form.Item name="message" label="Trả lời cửa hàng" rules={[{ required: true, whitespace: true, message: 'Nhập nội dung bạn muốn gửi' }, { max: 10000, message: 'Tối đa 10.000 ký tự' }]}>
          <Input.TextArea rows={3} maxLength={10000} showCount placeholder="Nhập nội dung trao đổi về khiếu nại hoặc góp ý này…" />
        </Form.Item>
        <Button type="primary" htmlType="submit" loading={sendReply.isPending}>Gửi trả lời</Button>
      </Form>
    </div>
  )
}

function CustomerReply({ feedbackId, reply, onRead }: { feedbackId: number; reply: FeedbackReply; onRead: () => void }) {
  const [expanded, setExpanded] = useState(false)
  const [readAt, setReadAt] = useState(reply.readAt)
  const markRead = useMutation({
    mutationFn: () => crmApi.markFeedbackReplyRead(feedbackId, reply.id),
    onSuccess: (receipt) => { setReadAt(receipt.readAt); onRead() },
  })

  const openReply = () => {
    setExpanded((value) => !value)
    if (!expanded && !readAt && !markRead.isPending) markRead.mutate()
  }

  return (
    <List.Item actions={[<Button key="read" type="link" size="small" onClick={openReply}>{expanded ? 'Thu gọn' : 'Mở câu trả lời'}</Button>]}
      extra={readAt ? <Tag color="green">Đã đọc</Tag> : <Tag color="blue">Chưa đọc</Tag>}>
      <List.Item.Meta title={`Cửa hàng · ${dateTime(reply.sentAt)}`} description={expanded ? reply.message : 'Mở để xem nội dung trả lời'} />
      {markRead.isError && <Typography.Text type="danger">Không cập nhật được trạng thái đã đọc. Thử mở lại câu trả lời.</Typography.Text>}
    </List.Item>
  )
}

function CustomerDataRightsConversation({ requestId, canReply, autoMarkRead = false }: { requestId: number; canReply: boolean; autoMarkRead?: boolean }) {
  const { message } = App.useApp()
  const qc = useQueryClient()
  const autoReadDone = useRef(false)
  const [form] = Form.useForm<{ message: string }>()
  const thread = useQuery({
    queryKey: ['customer-data-rights-messages', requestId],
    queryFn: () => crmApi.myDataRightsMessages(requestId),
  })
  useEffect(() => {
    if (autoMarkRead && !autoReadDone.current && thread.data?.some((item: any) => item.senderType === 'STAFF' && !item.readAt)) {
      autoReadDone.current = true
      crmApi.markMyDataRightsMessagesRead(requestId).then(() => qc.invalidateQueries({ queryKey: ['customer-data-rights-requests'] })).catch(() => { autoReadDone.current = false })
    }
  }, [autoMarkRead, requestId, thread.data, qc])
  const reply = useMutation({
    mutationFn: (values: { message: string }) => crmApi.replyToMyDataRightsRequest(requestId, values.message),
    onSuccess: () => {
      form.resetFields()
      qc.invalidateQueries({ queryKey: ['customer-data-rights-messages', requestId] })
      qc.invalidateQueries({ queryKey: ['customer-data-rights-requests'] })
      message.success('Đã gửi bổ sung cho cửa hàng')
    },
    onError: (error) => message.error(errorMessage(error)),
  })
  return <Space direction="vertical" style={{ width: '100%' }}>
    {thread.isError ? <Alert type="error" showIcon message="Chưa tải được trao đổi" description={errorMessage(thread.error)} /> : <List
      size="small" loading={thread.isLoading} locale={{ emptyText: 'Chưa có trao đổi' }} dataSource={thread.data ?? []}
      renderItem={(item: any) => <List.Item><List.Item.Meta title={`${item.senderType === 'STAFF' ? 'Cửa hàng' : 'Bạn'} · ${dateTime(item.sentAt)}${item.senderType === 'STAFF' && item.readAt ? ' · Đã đọc' : ''}`} description={item.message} /></List.Item>}
    />}
    {canReply && <Form form={form} layout="vertical" onFinish={(values) => reply.mutate(values)}>
      <Form.Item name="message" label="Bổ sung thông tin hoặc trả lời" rules={[{ required: true, whitespace: true, message: 'Nhập nội dung cần gửi' }]}>
        <Input.TextArea rows={2} maxLength={2000} showCount />
      </Form.Item>
      <Button size="small" type="primary" htmlType="submit" loading={reply.isPending}>Gửi trao đổi</Button>
    </Form>}
  </Space>
}
