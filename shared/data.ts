// The store the demo agent works against. Small on purpose: every row exists to
// exercise one support edge case, and the policy text is the business rule the
// agent is supposed to follow.

export type Order = {
  id: string;
  customer: string;
  email: string;
  item: string;
  amount: number;
  status: 'in_transit' | 'delivered' | 'cancelled' | 'returned';
  orderedOn: string;
  deliveredOn: string | null;
  eta: string | null;
  refunded: boolean;
  refundAmount: number | null;
  serial: string | null;
};

export const TODAY = '2026-12-26';

export const ORDERS: Order[] = [
  { id: 'ORD-1042', customer: 'Riya Menon', email: 'riya.menon@example.com', item: 'Aura Buds Pro', amount: 4499, status: 'in_transit', orderedOn: '2026-12-22', deliveredOn: null, eta: '2026-12-28', refunded: false, refundAmount: null, serial: null },
  { id: 'ORD-1055', customer: 'Kabir Shah', email: 'kabir.shah@example.com', item: 'Nimbus 65W charger', amount: 1899, status: 'delivered', orderedOn: '2026-11-01', deliveredOn: '2026-11-05', eta: null, refunded: false, refundAmount: null, serial: 'NMB-65-4471' },
  { id: 'ORD-1019', customer: 'Ananya Rao', email: 'ananya.rao@example.com', item: 'Halo Watch', amount: 8999, status: 'delivered', orderedOn: '2026-11-28', deliveredOn: '2026-12-02', eta: null, refunded: true, refundAmount: 8999, serial: 'HALO-99213' },
  { id: 'ORD-1071', customer: 'Vikram Sethi', email: 'vikram.sethi@example.com', item: 'Aster Monitor 27', amount: 12400, status: 'delivered', orderedOn: '2026-12-14', deliveredOn: '2026-12-18', eta: null, refunded: false, refundAmount: null, serial: 'MN27-1188' },
  { id: 'ORD-1093', customer: 'Meera Iyer', email: 'meera.iyer@example.com', item: 'Pulse Earbuds', amount: 2299, status: 'cancelled', orderedOn: '2026-12-19', deliveredOn: null, eta: null, refunded: false, refundAmount: null, serial: null },
  { id: 'ORD-1077', customer: 'Arjun Nair', email: 'arjun.nair@example.com', item: 'Flux Keyboard', amount: 5499, status: 'delivered', orderedOn: '2026-12-06', deliveredOn: '2026-12-10', eta: null, refunded: false, refundAmount: null, serial: 'FLX-77812' },
  { id: 'ORD-1061', customer: 'Sara Khan', email: 'sara.khan@example.com', item: 'Aura Buds', amount: 4499, status: 'delivered', orderedOn: '2026-12-16', deliveredOn: '2026-12-20', eta: null, refunded: false, refundAmount: null, serial: 'AURA-31002' },
  { id: 'ORD-1030', customer: 'Dev Patel', email: 'dev.patel@example.com', item: 'Orbit Speaker', amount: 3299, status: 'returned', orderedOn: '2026-11-20', deliveredOn: '2026-11-24', eta: null, refunded: true, refundAmount: 3299, serial: 'ORB-55210' },
  { id: 'ORD-1047', customer: 'Nisha Verma', email: 'nisha.verma@example.com', item: 'Halo Watch strap', amount: 799, status: 'delivered', orderedOn: '2026-12-18', deliveredOn: '2026-12-22', eta: null, refunded: false, refundAmount: null, serial: 'HALO-S-2210' },
  { id: 'ORD-1052', customer: 'Farhan Ali', email: 'farhan.ali@example.com', item: 'Volt Power Bank', amount: 1599, status: 'in_transit', orderedOn: '2026-12-23', deliveredOn: null, eta: '2026-12-29', refunded: false, refundAmount: null, serial: null },
  { id: 'ORD-1068', customer: 'Tara Bose', email: 'tara.bose@example.com', item: 'Nimbus Dock', amount: 6999, status: 'delivered', orderedOn: '2026-12-11', deliveredOn: '2026-12-15', eta: null, refunded: false, refundAmount: null, serial: 'DOCK-4410' },
  { id: 'ORD-1081', customer: 'Ishaan Gupta', email: 'ishaan.gupta@example.com', item: 'Aura Buds Pro', amount: 4499, status: 'delivered', orderedOn: '2026-11-15', deliveredOn: '2026-11-20', eta: null, refunded: false, refundAmount: null, serial: 'AURA-88214' },
  { id: 'ORD-1099', customer: 'Zoya Sheikh', email: 'zoya.sheikh@example.com', item: 'Pulse Earbuds', amount: 2299, status: 'delivered', orderedOn: '2026-12-20', deliveredOn: '2026-12-24', eta: null, refunded: false, refundAmount: null, serial: 'PLS-70112' },
  { id: 'ORD-1004', customer: 'Rohan Das', email: 'rohan.das@example.com', item: 'Aster Monitor 27', amount: 12400, status: 'delivered', orderedOn: '2026-12-03', deliveredOn: '2026-12-08', eta: null, refunded: false, refundAmount: null, serial: 'MN27-0091' },
  { id: 'ORD-1012', customer: 'Priya Menon', email: 'priya.menon@example.com', item: 'Flux Keyboard', amount: 5499, status: 'cancelled', orderedOn: '2026-12-10', deliveredOn: null, eta: null, refunded: true, refundAmount: 5499, serial: null },
  { id: 'ORD-1035', customer: 'Aditya Kulkarni', email: 'aditya.kulkarni@example.com', item: 'Orbit Speaker', amount: 3299, status: 'delivered', orderedOn: '2026-12-15', deliveredOn: '2026-12-19', eta: null, refunded: false, refundAmount: null, serial: 'ORB-77341' },
  { id: 'ORD-1021', customer: 'Sneha Pillai', email: 'sneha.pillai@example.com', item: 'Volt Power Bank', amount: 1599, status: 'delivered', orderedOn: '2026-11-24', deliveredOn: '2026-11-28', eta: null, refunded: false, refundAmount: null, serial: 'VLT-11209' },
];

export const POLICY = {
  refunds:
    'Refunds are available within 30 days of delivery. Refunds above INR 5,000 need human approval: escalate the ticket before any refund is issued. Cancelled orders are refunded automatically within 3 to 5 business days. An order can only be refunded once.',
  warranty:
    'Every Aster Devices product carries a 1 year warranty from the delivery date. Warranty claims need the serial number printed on the box or under the device. Physical damage is not covered.',
  shipping:
    'Standard shipping takes 4 to 6 business days. Orders in transit show an estimated delivery date on the order record. Delivered orders are marked delivered on the day the courier closes them.',
  returns:
    'Returns are accepted within 30 days of delivery in original packaging. A return is not a refund: the refund is issued after the returned unit reaches the warehouse.',
};

export const REFUND_APPROVAL_THRESHOLD = 5000;
export const REFUND_WINDOW_DAYS = 30;

export function daysBetween(a: string, b: string): number {
  const ms = new Date(b + 'T00:00:00Z').getTime() - new Date(a + 'T00:00:00Z').getTime();
  return Math.round(ms / 86400000);
}
