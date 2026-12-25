import type { VoucherDiscountType } from '@/lib/voucher'
// Types mirroring the app-core DTOs (com.coffeeshop.dto.response.*).

/** The only 3 roles: Quản lý, Nhân viên, Khách hàng. */
export type Role = 'ADMIN' | 'STAFF' | 'CUSTOMER'
export type CoffeeStatus = 'AVAILABLE' | 'SOLD_OUT' | 'HIDDEN' | 'DISCONTINUED'
export type OrderType = 'DINE_IN' | 'TAKE_AWAY' | 'DELIVERY'
export type OrderChannel = 'COUNTER' | 'QR' | 'ONLINE'
export type OrderStatus =
  | 'PENDING' | 'CONFIRMED' | 'PREPARING' | 'READY' | 'DELIVERING' | 'COMPLETED' | 'REJECTED' | 'CANCELLED'
  /** khách bùng: đồ đã pha mà khách không nhận / không trả tiền */
  | 'NO_SHOW'
export type PaymentMethod = 'CASH' | 'BANK_TRANSFER' | 'E_WALLET' | 'CARD'
export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED' | 'REFUND_PENDING'
/** quán tự giao: chờ giao → đang giao → đã giao / giao không thành công (BOOKED, DRIVER_ACCEPTED: dữ liệu cũ) */
export type ShipmentStatus = 'PENDING' | 'BOOKED' | 'DRIVER_ACCEPTED' | 'DELIVERING' | 'DELIVERED' | 'FAILED'
export type TableStatus = 'AVAILABLE' | 'OCCUPIED' | 'INACTIVE'
export type WorkStatus = 'ACTIVE' | 'ON_LEAVE' | 'RESIGNED'
export type IncidentType = 'WRONG_ITEM' | 'QUALITY' | 'LATE' | 'SPILLED' | 'MISSING_ITEM' | 'OTHER'
export type IncidentSeverity = 'LOW' | 'MEDIUM' | 'HIGH'
export type IncidentStatus = 'OPEN' | 'RESOLVED'

export interface User {
  id: number
  username: string
  fullName?: string
  email?: string
  phone?: string
  active: boolean
  roles: Role[]
  staffId?: number
  staffName?: string
  customerId?: number
  customerName?: string
  lastLoginAt?: string
  createdAt?: string
  createdBy?: string
}

/** One permission per screen (path) or action (path null) – like MES MENU_CD / MENU_PATH. */
export interface PermissionInfo {
  id: number
  code: string
  name: string
  path?: string
  module: 'core' | 'crm' | 'promotions' | 'stats' | 'system' | 'customer'
  description?: string
  sortOrder: number
}

export interface RoleInfo {
  id: number
  code: Role
  name: string
  description?: string
  active: boolean
  permissionCodes: string[]
  userCount: number
}

export interface LoginResponse {
  token: string
  user: User
  permissions: PermissionInfo[]
}

export interface AccountInfo {
  customerId: number
  fullName?: string
  phone: string
  email?: string
  loyaltyPoints: number
  registeredAt: string
  orderCount: number
  totalSpent: number
}

export interface MyVoucher {
  id: number
  code: string
  discountValue: number
  discountType?: VoucherDiscountType
  minOrderValue: number
  status: 'ISSUED' | 'USED' | 'EXPIRED' | 'REVOKED'
  issuedAt: string
  expiresAt?: string
  orderCode?: string
}

export interface PointHistory {
  id: number
  pointsChange: number
  reason?: string
  orderCode?: string
  createdAt: string
}

export interface Category {
  id: number
  name: string
  description?: string
  productType: CategoryProductType
  displayOrder: number
  /** số cà phê theo trạng thái (0 = danh mục trống, xóa được) */
  coffeeCount?: number
  availableCount?: number
  soldOutCount?: number
  hiddenCount?: number
  discontinuedCount?: number
}

export type CategoryProductType = 'DRINK' | 'FOOD' | 'ADD_ON'

export interface Coffee {
  id: number
  categoryId: number
  categoryName: string
  categoryType: CategoryProductType
  /** mã sản phẩm (SP001…) */
  code?: string
  name: string
  /** uploaded photo (images.id); imageUrl is then its /api/public/images/… path */
  imageId?: number
  imageUrl?: string
  price: number
  description?: string
  status: CoffeeStatus
  hasRecipe: boolean
  /** hệ thống tự hết món vì thiếu nguyên liệu */
  autoSoldOut?: boolean
}

export interface MenuCoffee {
  id: number
  name: string
  imageUrl?: string
  description?: string
  price: number
  sale?: number
  salePrice?: number
  promotionName?: string
  available: boolean
}

export interface Menu {
  categories: { id: number; name: string; description?: string; coffees: MenuCoffee[] }[]
  orderPromotions: {
    id: number
    name: string
    description?: string
    discountType?: 'PERCENTAGE' | 'FIXED_AMOUNT' | 'SPECIAL'
    discountPercent?: number
    minOrderAmount?: number
    endDate: string
  }[]
}

export interface Recipe {
  id: number
  coffeeId: number
  coffeeName: string
  brewMethod?: string
  version: number
  description?: string
  brewTimeMin?: number
  active: boolean
  materials: { materialId: number; materialName: string; unit: string; quantity: number; note?: string }[]
  steps: { stepNo: number; instruction: string }[]
  updatedAt?: string
  updatedBy?: string
}

/** đơn vị tính dùng chung; materialCount = số nguyên liệu đang dùng (đang dùng thì không xóa được) */
export interface Unit { id: number; name: string; materialCount: number }
/** quy cách đóng gói: 1 gói = size đơn vị tính của nguyên liệu */
export interface MaterialPackage { id: number; name: string; size: number }
export type ExpiryStatus = 'EXPIRED' | 'EXPIRING' | 'OK' | 'NO_EXPIRY'
/** lô nguyên liệu = 1 dòng nhập kho: quy cách × số gói, một hạn sử dụng chung */
export interface MaterialBatch {
  id: number
  code: string
  receiptCode?: string | null
  materialId: number
  materialName: string
  unit: string
  packageName?: string | null
  packageSize?: number | null
  packageCount?: number | null
  /** nhập vào / còn lại, theo đơn vị tính */
  quantity: number
  remaining: number
  expiryDate?: string | null
  receivedDate: string
  note?: string | null
  /** số ngày đến hạn (âm = quá hạn) */
  daysLeft?: number | null
  expiryStatus: ExpiryStatus
  warningDays: number
  /** lô đang tiêu hao của nguyên liệu */
  consuming: boolean
}
export interface MaterialBatchMovement {
  id: number
  kind: 'CONSUME' | 'RESTORE' | 'DISPOSE' | 'WASTE'
  quantity: number
  orderId?: number | null
  note?: string | null
  createdBy: string
  createdAt: string
}

/** nguyên liệu: tên, đơn vị tính, quy cách, các lô còn hàng; định lượng mỗi ly nằm ở công thức của món */
export interface Material {
  id: number
  name: string
  unit: string
  /** số lượng hiện có = tổng còn lại các lô */
  quantity: number
  /** Giá vốn cho một đơn vị nguyên liệu (đồng/g, ml, quả, ...), null khi chưa khai báo. */
  unitCost?: number | null
  /** lô còn hạn ≤ số ngày này thì cảnh báo */
  expiryWarningDays: number
  consumingBatchId?: number | null
  packages: MaterialPackage[]
  /** các lô còn hàng, hạn gần nhất trước */
  batches: MaterialBatch[]
  expiringBatches: number
  expiredBatches: number
  /** số ly pha được ít nhất trong các món dùng nguyên liệu này */
  cupsLeft?: number | null
  /** coffees whose active recipe uses this material (quantity per cup) */
  usedIn?: { kind: 'COFFEE'; id: number; name: string; quantity: number }[] | null
}

/** one status change of an order; fromStatus empty = the order was placed */
export interface OrderStatusChange {
  id: number
  fromStatus?: OrderStatus
  toStatus: OrderStatus
  /** staff name, or the account (customer, guest, system) */
  by: string
  note?: string
  at: string
}

export interface Staff {
  id: number
  fullName: string
  position?: string
  phone: string
  email?: string
  hireDate?: string
  workStatus: WorkStatus
  /** chỉ có ở danh sách nhân viên: tài khoản liên kết + role, ca tháng này, số đơn đã xử lý trong tháng */
  username?: string | null
  roles?: string[] | null
  accountActive?: boolean | null
  monthShifts?: number | null
  monthWorked?: number | null
  monthLate?: number | null
  monthOrders?: number | null
}

export interface DiningTable {
  id: number
  tableNo: string
  qrCode: string
  floor?: string
  area?: string
  floorId?: number | null
  areaId?: number | null
  capacity?: number
  status: TableStatus
  /** chỉ có ở danh sách bàn: đơn đang mở tại bàn và đơn tại bàn hôm nay */
  openOrders?: number | null
  openAmount?: number | null
  todayOrders?: number | null
  todayRevenue?: number | null
}

/** thống kê lượt khách của một bàn trong khoảng ngày (lượt suy ra từ đơn tại bàn) */
export interface TableStat {
  tableId: number; tableNo: string; floor?: string; area?: string; capacity?: number
  sessions: number
  /** số lượt đã xong, có tính thời gian ngồi */
  timedSessions: number
  avgMinutes?: number | null; longestMinutes?: number | null
  revenue: number; avgRevenue: number
  /** giờ có nhiều lượt bắt đầu nhất (0–23) */
  busiestHour?: number | null
}
export interface TableStats { from: string; to: string; tables: TableStat[] }

export interface CartItem {
  id: number
  coffeeId: number
  coffeeName: string
  imageUrl?: string
  quantity: number
  unitPrice: number
  note?: string
  subtotal: number
  available: boolean
}

export interface Cart {
  sessionCode: string
  status: 'OPEN' | 'ORDERED' | 'ABANDONED'
  tableId?: number
  tableNo?: string
  items: CartItem[]
  bundles?: {
    id: number; bundleId: number; name: string; imageUrl?: string; quantity: number; selected: number[];
    components?: { coffeeId: number; name: string; quantity: number; optional: boolean; choiceGroup?: string | null; unitPrice: number }[];
    unitPrice: number; total: number
  }[]
  subtotal: number
}

export interface PriceQuote {
  lines: {
    coffeeId: number
    coffeeName: string
    quantity: number
    listPrice: number
    unitPrice: number
    promotionName?: string
    lineTotal: number
    note?: string
  }[]
  subtotal: number
  promotionName?: string
  promotionDiscount: number
  voucherCode?: string
  voucherDiscount: number
  voucherMessage?: string
  shippingFee: number
  total: number
  unavailableItems: string[]
  /** đơn giao: khu vực quyết định phí ("Phường …, Thành phố …") và quãng đường quán → địa chỉ (chỉ để hiển thị) */
  deliveryZone?: string
  deliveryDistanceKm?: number
  /** ghi chú phí giao (miễn phí cho khách VIP / thân thiết…) */
  deliveryNote?: string
  /** tổng thời gian pha chế (phút): "Thời gian pha" ở công thức của từng món × số lượng */
  prepMinutes?: number
  /** thời gian giao theo cấu hình khu vực (phút) */
  deliveryMinutes?: number
}

export interface Payment {
  id: number
  orderId: number
  method: PaymentMethod
  amount: number
  status: PaymentStatus
  transactionCode?: string
  paidAt?: string
  refundAmount: number
  /** hoàn tiền: lúc xong, mã giao dịch hoàn (VNPAY / chuyển khoản tay), ghi chú */
  refundedAt?: string; refundRef?: string; refundNote?: string
  orderCode?: string; customerName?: string; customerPhone?: string; cancelReason?: string
}

export interface Shipment {
  id: number
  orderId: number
  orderCode: string
  recipientName: string
  recipientPhone: string
  address: string
  /** điểm khách xác nhận trên bản đồ (null = địa chỉ cũ, chỉ có chữ) */
  lat?: number | null
  lng?: number | null
  /** quãng đường quán → địa chỉ (km, ước tính) và khu vực tính phí */
  distanceKm?: number
  zone?: string
  shippingFee: number
  status: ShipmentStatus
  deliveredAt?: string
  note?: string
  orderStatus?: OrderStatus
  /** người giao được phân công */
  shipperId?: number; shipperName?: string; shipperPhone?: string; assignedAt?: string
  /** lúc mang đi giao */
  pickedUpAt?: string
  /** giờ hẹn giao của đơn (trống = giao ngay) */
  pickupTime?: string
  orderTotal?: number
  /** đã thanh toán đủ (không phải thu hộ) */
  paid?: boolean
  orderNote?: string
}

/** nhân viên có thể giao + số đơn đang cầm, hôm nay đã giao / thất bại, phút giao trung bình hôm nay */
export interface ShipperStat {
  id: number; fullName: string; phone: string; position?: string
  pending: number; delivering: number; deliveredToday: number; failedToday: number; avgMinutesToday?: number
}
export interface RouteStop {
  shipmentId: number; orderCode: string; recipientName: string; recipientPhone: string; address: string
  lat?: number; lng?: number; status: ShipmentStatus
  /** WARD / PROVINCE: bản đồ không biết số nhà, điểm chỉ là trung tâm phường / tỉnh */
  precision?: 'ADDRESS' | 'WARD' | 'PROVINCE'
}
/** tuyến giao gợi ý: quán → các điểm theo thứ tự; path null = nối thẳng */
export interface RoutePlan {
  shopAddress: string; shopLat: number; shopLng: number; stops: RouteStop[]; unlocated: RouteStop[]
  path?: [number, number][] | null; km?: number; minutes?: number; googleMapsUrl?: string
}

export interface OrderItem {
  id: number
  coffeeId: number
  /** mã sản phẩm */
  coffeeCode?: string
  coffeeName: string
  imageUrl?: string
  quantity: number
  /** giá niêm yết lúc đặt; > unitPrice khi món được giảm giá */
  listPrice: number
  unitPrice: number
  lineTotal: number
  note?: string
}

export interface Order {
  id: number
  orderCode: string
  /** số thứ tự trong ngày (đơn đầu ngày = 1): gọi số, in phiếu / tem / hóa đơn */
  dailyNo?: number | null
  status: OrderStatus
  orderType: OrderType
  channel: OrderChannel
  customerId?: number
  customerName?: string
  customerPhone?: string
  tableId?: number
  tableNo?: string
  staffId?: number
  staffName?: string
  promotionName?: string
  /** tổng tiền món (đã trừ giảm giá theo món) */
  subtotal: number
  /** giảm theo món: (giá niêm yết − giá bán) × SL, đã trừ sẵn trong subtotal */
  itemDiscount: number
  /** đợt giảm giá theo đơn */
  promotionDiscount: number
  voucherCode?: string
  voucherDiscount: number
  /** promotionDiscount + voucherDiscount, trừ trên subtotal */
  discountAmount: number
  shippingFee: number
  totalAmount: number
  note?: string
  cancelReason?: string
  pickupTime?: string
  orderedAt: string
  /** giờ phải bắt đầu pha (chỉ có ở danh sách điều phối) */
  brewStartAt?: string
  paid: boolean
  items: OrderItem[]
  payments: Payment[]
  shipment?: Shipment
}

export interface Incident {
  id: number
  orderId: number
  orderCode: string
  handledByName?: string
  type: IncidentType
  severity?: IncidentSeverity
  reason?: string
  description?: string
  resolution?: string
  status: IncidentStatus
  reportedAt: string
  reportedBy?: string
  resolvedAt?: string
  vouchers: { code: string; discountValue: number; discountType?: VoucherDiscountType; expiresAt?: string }[]
  /** hành động khi xử lý: làm lại món / hoàn tiền một phần / khách bùng */
  action?: IncidentAction
  refundAmount?: number
  /** các món đã làm lại, VD "2 × Latte" */
  remakeNote?: string
}

export type IncidentAction = 'NONE' | 'REMAKE' | 'REFUND' | 'NO_SHOW'

/** Loại voucher đang phát được, để chọn khi đền bù sự cố */
export interface IncidentVoucherOption {
  id: number
  name: string
  discountValue: number
  discountType?: VoucherDiscountType
  minOrderValue: number
  quantity: number
  validDays?: number
  remaining: number
}

export interface CustomerLookup {
  id: number
  fullName?: string
  phone: string
  loyaltyPoints: number
  /** số đơn khách đã bùng (đồ đã pha mà không nhận / không trả tiền) */
  noShowCount?: number
  addresses: {
    id: number
    label?: string
    recipientName: string
    recipientPhone: string
    address: string
    isDefault: boolean
  }[]
}

export interface DashboardKpi { orders: number; completed: number; cancelled: number; revenue: number; avgOrderValue: number }
export interface DashboardTopCoffee { coffeeId: number; name: string; quantity: number }
/** Tổng quan vận hành: hôm nay vs hôm qua, kênh, giờ, đơn chờ lâu, bàn, giao hàng, ca thu ngân, nhân viên, cảnh báo */
export interface Dashboard {
  todayOrders: number
  todayRevenue: number
  activeOrders: number
  topCoffeesThisWeek: DashboardTopCoffee[]
  today: DashboardKpi
  yesterday: DashboardKpi
  channels: { channel: OrderChannel; orders: number; revenue: number }[]
  activeByStatus: Record<string, number>
  hours: { hour: number; today: number; yesterday: number }[]
  lateOrders: { id: number; orderCode: string; status: OrderStatus; channel: OrderChannel; tableNo?: string; waitingMinutes: number }[]
  tables: { total: number; occupied: number }
  delivery: { waiting: number; delivering: number; deliveredToday: number }
  cashShift?: CashShift | null
  staffing: { scheduled: number; working: number; late: number; absent: number; workingNames: string[] }
  alerts: { soldOutCoffees: string[]; openIncidents: number; refundPending: number; failedNotifications: number; failedInvoices: number; expiringBatches: number; expiredBatches: number }
  topCoffeesToday: DashboardTopCoffee[]
  generatedAt: string
}

export interface DeliveryAddress {
  label?: string
  recipientName: string
  recipientPhone: string
  address: string
  /** điểm khách chấm / xác nhận trên bản đồ */
  lat?: number | null
  lng?: number | null
}

/** ca thu ngân; while open the sales figures are live */
export interface CashShift {
  id: number
  code: string
  open: boolean
  staffName?: string
  openedAt: string
  openingCash: number
  closedAt?: string
  closedByName?: string
  orderCount: number
  cashSales: number
  transferSales: number
  cardSales: number
  ewalletSales: number
  totalSales: number
  cashIn: number
  cashOut: number
  /** tiền mặt lý thuyết = đầu ca + bán tiền mặt + thu − chi */
  expectedCash: number
  countedCash?: number
  /** thực đếm − lý thuyết (âm = thiếu) */
  difference?: number
  /** "500000:2,200000:5" */
  denominations?: string
  differenceReason?: string
  nextOpeningCash?: number
  handoverCash?: number
  receivedBy?: string
  note?: string
  movements: { id: number; type: 'IN' | 'OUT'; amount: number; reason: string; staffName?: string; at: string }[]
}

export interface WorkShift { id: number; name: string; startTime: string; endTime: string; graceMinutes: number; color?: string; active: boolean; minutes: number }
/** SCHEDULED, WORKING, DONE, MISSING_OUT (quên chấm ra), ABSENT (vắng), LEAVE (nghỉ P / KL) */
export type AttendanceState = 'SCHEDULED' | 'WORKING' | 'DONE' | 'MISSING_OUT' | 'ABSENT' | 'LEAVE'
export interface ShiftAssignment {
  id: number
  staffId: number
  staffName: string
  shiftId: number
  shiftName: string
  color?: string
  workDate: string
  startTime: string
  endTime: string
  position?: string
  checkInAt?: string
  checkOutAt?: string
  leaveType?: 'P' | 'KL'
  state: AttendanceState
  lateMinutes: number
  earlyLeaveMinutes: number
  workedMinutes: number
  note?: string
  adjustedBy?: string
}
export interface TimesheetRow {
  staffId: number; staffName: string; position?: string; scheduled: number; worked: number; workedHours: number
  lateTimes: number; lateMinutes: number; earlyTimes: number; absent: number; leavePaid: number; leaveUnpaid: number; missingOut: number
  /** day of month → giờ công "6.0", P, KL, V (vắng), ? (quên chấm ra) */
  days: Record<number, string>
}
export interface Timesheet { year: number; month: number; daysInMonth: number; rows: TimesheetRow[] }

export interface AuditLog {
  id: number; username?: string; module: string; action: string; method: string; path: string; entityId?: string
  statusCode: number; durationMs: number; ip?: string; detail?: string; createdAt: string
}

/** giao dịch cổng thanh toán (VNPAY) để đối soát; mismatch = why it needs a look */
export interface PaymentTransaction {
  id: number; provider: string; type: 'PAY' | 'REFUND'; txnRef: string; amount: number
  status: 'PENDING' | 'SUCCESS' | 'FAILED' | 'EXPIRED'
  bankCode?: string; providerTxnNo?: string; responseCode?: string; responseText?: string
  createdAt: string; completedAt?: string; expireAt?: string; ipnCount: number
  orderId: number; orderCode: string; paymentId: number; paymentMethod: PaymentMethod; paymentAmount: number; paymentStatus: PaymentStatus
  mismatch?: string; reconciled: boolean; reconciledBy?: string; reconciledAt?: string; reconcileNote?: string
}

/** cửa hàng: địa chỉ (điểm xuất phát người giao), giờ mở cửa "HH:mm[:ss]", miễn phí ship từ, đơn tối thiểu, nhóm khách CRM miễn phí ship */
export interface DeliverySettings {
  shopAddress: string; shopLat?: number; shopLng?: number; openTime?: string; closeTime?: string
  freeShipThreshold?: number; minOrderAmount?: number; provider?: string
  freeShipGroupIds?: number[]
  /** khách đã bùng ≥ N đơn thì đặt online / QR phải thanh toán trước; 0 = tắt */
  noShowLimit?: number
  /** mọi nhóm khách CRM (chỉ đọc) */
  groups?: { id: number; name: string }[]
}
/** phường / xã khác tỉnh: phí riêng (fee trống = theo tỉnh) hoặc không giao */
export interface DeliveryWardRule { name: string; fee?: number | null; deliveryMinutes?: number | null; blocked: boolean }
/** tỉnh / thành giao được + phí mặc định */
export interface DeliveryArea { id: number; name: string; fee: number; deliveryMinutes: number; active: boolean; wards: DeliveryWardRule[] }
export interface ShipmentEvent { id: number; source: 'STAFF' | 'PARTNER' | 'SYSTEM'; status?: ShipmentStatus; note?: string; by?: string; at: string }

/** hóa đơn điện tử khởi tạo từ máy tính tiền */
export interface Invoice {
  id: number; orderId: number; orderCode: string; dailyNo?: number | null
  kind: 'ORIGINAL' | 'REPLACEMENT' | 'ADJUSTMENT'; relatedId?: number; relatedNo?: string
  status: 'PENDING' | 'ISSUED' | 'FAILED' | 'REPLACED'
  templateCode: string; series: string; invoiceNo?: string; taxAuthorityCode?: string; lookupCode?: string; lookupUrl?: string
  sellerName: string; sellerTaxCode: string; sellerAddress: string
  buyerName?: string; buyerCompany?: string; buyerTaxCode?: string; buyerAddress?: string; buyerEmail?: string; buyerPhone?: string; buyerIdNumber?: string
  amountBeforeTax: number; vatRate?: number; vatAmount: number; totalAmount: number; paymentMethod?: string; reason?: string
  attempts: number; lastError?: string; issuedAt?: string; createdAt: string
  lines: { lineNo: number; name: string; unit: string; quantity: number; unitPrice: number; amount: number }[]
}
export interface InvoiceSettings {
  sellerName: string; sellerTaxCode: string; sellerAddress?: string; vatRate?: number
  seriesSuffix: string; taxOfficeCode?: string; lookupUrl?: string
  // chỉ đọc: địa chỉ quán (dùng khi để trống địa chỉ), ký hiệu năm nay, số cuối đã cấp, chế độ nhà cung cấp
  shopAddress?: string; templateCode?: string; series?: string; lastNo?: string; simulated?: boolean
}
export interface InvoiceBuyer {
  buyerName?: string; buyerCompany?: string; buyerTaxCode?: string; buyerAddress?: string; buyerEmail?: string; buyerPhone?: string; buyerIdNumber?: string
}
export interface NotificationTemplate { code: string; name: string; enabled: boolean; znsTemplateId?: string; smsContent: string; smsFallback: boolean; emailEnabled: boolean; updatedBy?: string }
/** kênh nào gửi thật; false = đang mô phỏng */
export interface NotificationChannels { smsLive: boolean; smsProvider?: 'ANDROID' | 'ESMS'; znsLive: boolean; emailLive: boolean; zaloBotLive?: boolean }
export interface NotificationMessage {
  id: number; orderCode?: string; templateCode: string; phone: string; email?: string; status: 'PENDING' | 'SENT' | 'DELIVERED' | 'FAILED'
  channel?: 'ZNS' | 'SMS' | 'EMAIL'; content?: string; attempts: number; providerRef?: string; error?: string; sentAt?: string; createdAt: string
}

export type SubscriptionFrequency = 'DAILY' | 'WEEKLY'
export type SubscriptionStatus = 'ACTIVE' | 'PAUSED' | 'CANCELLED'
/** gói giao cà phê định kỳ: lịch (mỗi ngày / các thứ), giờ giao cố định; đơn tự tạo trước giờ giao, trả khi nhận */
export interface Subscription {
  id: number; code: string; customerId: number; customerName?: string; customerPhone: string
  addressId: number; recipientName: string; recipientPhone: string; address: string
  frequency: SubscriptionFrequency; days: number[]; schedule: string; deliveryTime: string
  startDate: string; endDate?: string; status: SubscriptionStatus; note?: string
  items: { coffeeId: number; coffeeName: string; price: number; quantity: number; note?: string; available: boolean }[]
  itemsTotal: number
  /** lần giao kế tiếp (trống = không hoạt động / hết hạn) */
  nextDelivery?: string
  lastRunDate?: string; lastError?: string; lastOrderCode?: string; orderCount: number
}
export interface SubscriptionPayload {
  customerName?: string; customerPhone?: string
  delivery: { recipientName: string; recipientPhone: string; address: string }
  items: { coffeeId: number; quantity: number; note?: string }[]
  frequency: SubscriptionFrequency; days?: number[]; deliveryTime: string; startDate: string; endDate?: string; note?: string
}
/** một dòng lịch hẹn giao / nhận; orderId trống = lần giao dự kiến của gói định kỳ (đơn sẽ tự tạo lúc autoCreateAt) */
export interface ScheduleRow {
  orderId?: number; orderCode?: string; status?: OrderStatus; orderType: OrderType
  customerName?: string; phone?: string; address?: string; zone?: string; items: string; cups: number
  scheduled: boolean; deliverAt: string; prepMinutes: number; travelMinutes: number; brewStartAt: string
  urgency: 'LATE' | 'NOW' | 'SOON' | 'LATER' | 'STARTED'
  shipperName?: string; subscriptionCode?: string; autoCreateAt?: string; note?: string
}

/** Một ô trên sơ đồ bàn (order tại quầy) */
export interface TableBoard {
  id: number
  tableNo: string
  floor?: string
  area?: string
  capacity?: number
  status: TableStatus
  /** còn đơn đang làm hoặc chưa thu tiền */
  occupied: boolean
  orderCount: number
  total: number
  unpaid: number
  /** giờ gọi đơn đầu tiên */
  since?: string
  /** đơn khách tự gọi qua QR chưa nhận pha */
  waiting: number
}

/** điểm trên bản đồ: {@code precision} ADDRESS (đúng điểm) / WARD / PROVINCE (gần đúng: trung tâm phường / tỉnh) */
export interface GeoPoint { lat: number; lng: number; precision: 'ADDRESS' | 'WARD' | 'PROVINCE'; address?: string | null }

/** khu vực trong một tầng; tables = số bàn đang xếp vào */
export interface TableArea { id: number; floorId: number; name: string; sortOrder: number; tables: number }
/** tầng của sơ đồ bàn kèm khu vực; tables = số bàn đang xếp vào tầng */
export interface TableFloor { id: number; name: string; sortOrder: number; tables: number; areas: TableArea[] }
