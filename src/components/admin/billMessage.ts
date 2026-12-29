import type { AdminPaymentVerification } from '../../data/adminMockData.ts';

const rupiah = (n: number) => 'Rp ' + n.toLocaleString('id-ID');
const remaining = (b: AdminPaymentVerification) => b.remaining_amount ?? b.amount;

/** Satu pesan WA per anak: semua tagihan yang belum lunas, rinciannya, dan totalnya */
export function billMessage(item: AdminPaymentVerification, all: AdminPaymentVerification[], portalUrl: string) {
  const open = all.filter((b) => b.student_id === item.student_id && b.status !== 'lunas');
  const bills = (open.length ? open : [item]).slice().sort((a, b) => periodOrder(a.billing_month) - periodOrder(b.billing_month));

  const blocks = bills.map((b) => {
    const items = b.line_items || [];
    const paid = b.amount - remaining(b);
    return [
      `*${b.billing_title || 'SPP Bulanan'} (${b.billing_month})*: ${rupiah(remaining(b))}`,
      // Rincian hanya perlu jika ada lebih dari satu komponen
      ...(items.length > 1 ? items.map((i) => `- ${i.description}: ${rupiah(i.line_total)}`) : []),
      ...(paid > 0 ? [`- Sudah dibayar: ${rupiah(paid)}`] : []),
      ...(b.upload_date?.startsWith('Jatuh tempo') ? [b.upload_date] : []),
    ].join('\n');
  });

  return [
    'Halo Ayah/Bunda, berikut tagihan les Speak Now English Course.',
    `Nama: ${item.student_name}`,
    ...blocks,
    bills.length > 1 ? `*Total yang belum dibayar: ${rupiah(bills.reduce((sum, b) => sum + remaining(b), 0))}*` : '',
    portalUrl ? `Portal wali: ${portalUrl}` : '',
    'Terima kasih.\nMam Riesta',
  ]
    .filter(Boolean)
    .join('\n\n');
}

const MONTHS = ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember'];

/** "Desember 2026" -> angka urut; periode yang tidak dikenali ditaruh di akhir */
function periodOrder(period: string) {
  const [month, year] = period.toLowerCase().split(' ');
  const index = MONTHS.indexOf(month);
  return index < 0 || !Number(year) ? Number.MAX_SAFE_INTEGER : Number(year) * 12 + index;
}
