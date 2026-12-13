import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Alert, Space, Tag } from 'antd'
import { CustomerDisplayButton } from './pos/CustomerDisplayButton'
import { HeldTabs } from './pos/HeldTabs'
import { PosOrdersPanel } from './pos/PosOrdersPanel'
import { takeHeld } from '@/lib/posHeld'
import { Link, useSearchParams } from 'react-router-dom'
import { P, usePerm } from '@/lib/perm'
import { coreApi } from '@/api/core'
import { PageHeader } from '../components/PageHeader'
import { FloorPlan } from './pos/FloorPlan'
import { PosOrder, type PosTarget } from './pos/PosOrder'

/**
 * Order tại quầy (BPMN-01, nhánh "Tại quầy"). Màn chính là sơ đồ bàn theo tầng / khu vực: bấm bàn trống để gọi món,
 * khách ngồi bàn trả sau — thanh toán xong bàn trống lại. Mang về và giao hàng là hai mục riêng ở đầu màn.
 */
export function PosPage() {
  const [target, setTarget] = useState<PosTarget | null>(null)
  // mỗi lần mở màn order (kể cả đổi loại đơn / mở đơn chờ) là một màn mới, giỏ lấy từ target.draft
  const [seq, setSeq] = useState(0)
  const open = (t: PosTarget | null) => { setSeq((n) => n + 1); setTarget(t) }
  const { can, canAny } = usePerm()
  // điều phối rút gọn cạnh sơ đồ bàn (ai xem được màn điều phối)
  const board2 = canAny(P.ORDERS, P.SHIPMENTS)
  // ?table=ID: mở thẳng màn order của bàn (từ màn quét QR bàn trên điện thoại)
  const [params, setParams] = useSearchParams()
  const openTable = Number(params.get('table')) || undefined
  const { data: board } = useQuery({ queryKey: ['tables', 'board'], queryFn: coreApi.tableBoard, enabled: !!openTable })
  useEffect(() => {
    const t = openTable && board?.find((b) => b.id === openTable)
    if (!t) return
    setTarget({ kind: 'TABLE', table: t })
    setParams({}, { replace: true })
  }, [openTable, board, setParams])
  // cash taken at the counter belongs to the open cashier shift
  const { data: shift, isFetched: shiftChecked } = useQuery({ queryKey: ['cash-shift'], queryFn: coreApi.currentShift, enabled: can(P.CASH_SHIFTS) || can(P.POS) })

  return (
    <>
      {!target && <PageHeader title="Order tại quầy" subtitle="Chọn bàn để gọi món, hoặc tạo đơn mang về / giao hàng"
        extra={<Space>{shift && <Tag color="green">Ca {shift.code} · {shift.staffName}</Tag>}<CustomerDisplayButton /></Space>} />}
      {shiftChecked && !shift && (
        <Alert type="warning" showIcon style={{ marginBottom: 12 }} message="Chưa mở ca thu ngân"
          description={<>Tiền thu tại quầy được tính vào ca đang mở để chốt két cuối ca. <Link to="/admin/cash-shifts">Mở ca</Link></>} />
      )}
      {target
        ? <PosOrder key={seq} target={target} onBack={() => open(null)} onSwitch={open} />
        : <div className={board2 ? 'a-pos-home' : undefined}>
            <div>
              <HeldTabs onOpen={(h) => { takeHeld(h.id); open({ kind: h.kind, draft: h }) }} />
              <FloorPlan onPick={open} />
            </div>
            {board2 && <PosOrdersPanel />}
          </div>}
    </>
  )
}
