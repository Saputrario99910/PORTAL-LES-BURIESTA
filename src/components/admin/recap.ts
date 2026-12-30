import type { AdminPaymentVerification } from '../../data/adminMockData.ts';

export const rupiah = (n: number) => 'Rp ' + n.toLocaleString('id-ID');

const MONTHS = ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember'];

const periodOrder = (period: string) => {
  const [month, year] = period.toLowerCase().split(' ');
  return (Number(year) || 0) * 12 + MONTHS.indexOf(month);
};

/** Daftar bulan tagihan yang ada, terbaru di atas */
export const periodsOf = (bills: AdminPaymentVerification[]) =>
  [...new Set(bills.map((b) => b.billing_month))].sort((a, b) => periodOrder(b) - periodOrder(a));

/** Rekap menurut bulan tagihan, dikelompokkan per kelas */
export function buildRecap(all: AdminPaymentVerification[], period: string) {
  const rows = all
    .filter((b) => b.billing_month === period)
    .map((b) => {
      const paid = b.status === 'lunas' ? b.amount : Math.min(b.paid_amount || 0, b.amount);
      return {
        name: b.student_name,
        className: b.student_class,
        title: b.billing_title || 'SPP Bulanan',
        amount: b.amount,
        paid,
        remaining: b.amount - paid,
        status: paid >= b.amount ? 'Lunas' : paid > 0 ? 'Cicilan' : 'Belum bayar',
      };
    })
    .sort((a, b) => a.className.localeCompare(b.className) || a.name.localeCompare(b.name));

  const sum = (list: typeof rows) => ({
    amount: list.reduce((n, r) => n + r.amount, 0),
    paid: list.reduce((n, r) => n + r.paid, 0),
    remaining: list.reduce((n, r) => n + r.remaining, 0),
  });

  // Seorang anak dihitung lunas hanya jika semua tagihannya di bulan itu lunas
  const students = new Map<string, boolean>();
  rows.forEach((r) => {
    const key = `${r.className}|${r.name}`;
    students.set(key, (students.get(key) ?? true) && r.status === 'Lunas');
  });
  const paidStudents = [...students.values()].filter(Boolean).length;

  return {
    period,
    total: sum(rows),
    paidStudents,
    unpaidStudents: students.size - paidStudents,
    classes: [...new Set(rows.map((r) => r.className))].map((name) => {
      const list = rows.filter((r) => r.className === name);
      return { name, rows: list, total: sum(list) };
    }),
  };
}

export type Recap = ReturnType<typeof buildRecap>;

/** CSV bertitik koma supaya langsung rapi di Excel berbahasa Indonesia */
export function recapCsv(recap: Recap) {
  // Awalan = + - @ dibaca Excel sebagai rumus
  const cell = (v: string | number) => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const lines: (string | number)[][] = [
    ['REKAP TAGIHAN SPEAK NOW ENGLISH COURSE'],
    ['Bulan tagihan', recap.period],
    [],
    ['Kelas', 'Nama Siswa', 'Tagihan', 'Jumlah (Rp)', 'Terbayar (Rp)', 'Sisa (Rp)', 'Status'],
    ...recap.classes.flatMap((c) => c.rows.map((r) => [r.className, r.name, r.title, r.amount, r.paid, r.remaining, r.status])),
    ['TOTAL', '', '', recap.total.amount, recap.total.paid, recap.total.remaining, ''],
  ];
  return '\uFEFF' + lines.map((l) => l.map(cell).join(';')).join('\r\n');
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Halaman laporan siap cetak (A4) dengan kop surat */
export function recapHtml(recap: Recap, origin: string) {
  const today = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  const money = (n: number) => `<td class="n">${rupiah(n)}</td>`;
  const classes = recap.classes
    .map(
      (c) => `<h3>Kelas ${esc(c.name)}</h3>
<table>
<thead><tr><th class="no">No</th><th>Nama Siswa</th><th>Tagihan</th><th class="n">Jumlah</th><th class="n">Terbayar</th><th class="n">Sisa</th><th>Status</th></tr></thead>
<tbody>${c.rows
        .map(
          (r, i) => `<tr><td class="no">${i + 1}</td><td>${esc(r.name)}</td><td>${esc(r.title)}</td>${money(r.amount)}${money(r.paid)}${money(r.remaining)}<td>${r.status}</td></tr>`
        )
        .join('')}
<tr class="sum"><td></td><td colspan="2">Jumlah kelas</td>${money(c.total.amount)}${money(c.total.paid)}${money(c.total.remaining)}<td></td></tr></tbody>
</table>`
    )
    .join('');

  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Rekap Tagihan ${esc(recap.period)} - Speak Now</title>
<style>
@page { size: A4; margin: 14mm; }
* { box-sizing: border-box; }
body { margin: 0; font: 10.5pt Georgia, 'Times New Roman', serif; color: #111827; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
header { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding-bottom: 10px; border-bottom: 3px solid #0d1445; box-shadow: 0 3px 0 -1px #fff, 0 4px 0 -1px #cf3a3a; }
header img { height: 70px; }
header div { text-align: right; font-size: 9.5pt; line-height: 1.5; }
header strong { display: block; font-size: 15pt; color: #0d1445; letter-spacing: .3px; }
h2 { text-align: center; font-size: 13pt; margin: 20px 0 2px; text-transform: uppercase; letter-spacing: 1px; }
.sub { text-align: center; margin: 0 0 16px; }
.cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 6px; }
.cards div { border: 1px solid #cbd5e1; border-top: 3px solid #0d1445; padding: 7px 10px; font-size: 9pt; }
.cards b { display: block; font-size: 13pt; margin-top: 2px; }
h3 { font-size: 11pt; margin: 16px 0 6px; color: #0d1445; break-after: avoid; }
table { width: 100%; border-collapse: collapse; font-size: 9pt; }
th, td { border: 1px solid #cbd5e1; padding: 4px 6px; text-align: left; }
th { background: #0d1445; color: #fff; }
tr { break-inside: avoid; }
.n { text-align: right; white-space: nowrap; }
.no { width: 28px; text-align: center; }
.sum td { font-weight: bold; background: #f1f5f9; }
.sign { margin: 34px 0 0 auto; width: 250px; text-align: center; break-inside: avoid; }
.sign p { margin: 0; }
.sign .name { margin-top: 66px; font-weight: bold; text-decoration: underline; }
</style></head><body>
<header>
<img src="${origin}/logo-full.png" alt="Speak Now English Course">
<div><strong>SPEAK NOW ENGLISH COURSE</strong>Admin: Ibu Khalif Rahmi Riesta Fauzi<br>WhatsApp: 0899-2924-913</div>
</header>
<h2>Laporan Rekap Tagihan Bulanan</h2>
<p class="sub">Bulan tagihan: <b>${esc(recap.period)}</b></p>
<div class="cards">
<div>Total tagihan<b>${rupiah(recap.total.amount)}</b></div>
<div>Sudah diterima<b>${rupiah(recap.total.paid)}</b></div>
<div>Belum dibayar<b>${rupiah(recap.total.remaining)}</b></div>
</div>
<p>Siswa lunas: <b>${recap.paidStudents}</b> &nbsp;|&nbsp; Siswa belum lunas: <b>${recap.unpaidStudents}</b></p>
${classes}
<div class="sign"><p>Dicetak ${today}</p><p>Mengetahui,</p><p class="name">Khalif Rahmi Riesta Fauzi</p><p>Speak Now English Course</p></div>
</body></html>`;
}
