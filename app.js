'use strict';
const $ = id => document.getElementById(id);
const TABS = [['nay', 'Hôm nay'], ['dm', 'Danh mục'], ['ls', 'Lịch sử'], ['loc', 'Bộ lọc']];
const NGUONG = { lo: -0.2, tyTrong: 0.3, coTucNgay: 45 };   // ngưỡng cho mục "Cần chú ý"
const PHI_BAN = 0.0015, THUE_BAN = 0.001;
let data = null, tab = 'nay', sub = 'lenh', sym = '', loading = false;

/* Mọi chữ lấy từ Sheet đều đi qua esc() trước khi đưa vào trang. */
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mau = m => m === 'Lãi' ? 'up' : m === 'Lỗ' ? 'down' : '';
const dau = v => v > 0 ? 'up' : v < 0 ? 'down' : '';
const num = s => { const v = Number(String(s == null ? '' : s).replace(/\./g, '').replace(',', '.').replace('−', '-')); return isFinite(v) ? v : 0; };
const nf = v => Math.round(v).toLocaleString('vi-VN');
const tr = v => Math.abs(v) >= 1e6 ? (v / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + ' tr' : nf(v) + ' đ';
const pct = v => (v > 0 ? '+' : '') + (v * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + '%';
const cfg = () => ({ url: localStorage.getItem('url') || '', key: localStorage.getItem('key') || '' });

function holdings() {
  const rows = data.dangGiu.map(r => {
    const h = {
      ma: r['Mã'], sl: num(r['Đang có']), giaVon: num(r['Giá vốn BQ']), gia: num(r['Giá hiện tại']), von: num(r['Vốn còn lại']),
      giaTri: num(r['Giá trị hiện tại']), lai: num(r['Lãi lỗ tạm tính']), coTuc: num(r['Cổ tức tiền'])
    };
    h.pct = h.von ? h.lai / h.von : 0;
    h.hoaVon = h.sl ? h.von / (h.sl * (1 - PHI_BAN - THUE_BAN)) : 0;
    return h;
  });
  const tong = rows.reduce((s, h) => s + h.giaTri, 0);
  rows.forEach(h => h.tyTrong = tong ? h.giaTri / tong : 0);
  return rows.sort((a, b) => b.tyTrong - a.tyTrong);
}

function ngay(s) { const p = String(s).split('/').map(Number); return new Date(p[2], p[1] - 1, p[0]); }

const item = (title, note, result, color, value) => `<div class="card"><div class="row">
  <div><b>${esc(title)}</b><div class="muted">${esc(note)}</div></div>
  <div class="right">${value ? `<b>${esc(value)}</b>` : ''}<div class="${mau(color)}">${esc(result)}</div></div></div></div>`;
const bar = v => `<svg class="bar" viewBox="0 0 100 4" preserveAspectRatio="none"><rect class="track" width="100" height="4"/><rect class="fill" width="${Math.max(1, Math.min(100, v * 100))}" height="4"/></svg>`;
const line = (k, v, cls) => `<div class="row line"><span>${esc(k)}</span><span class="${cls || ''}">${esc(v)}</span></div>`;
const tapCard = (ma, inner) => `<button type="button" class="card tap" data-sym="${esc(ma)}">${inner}</button>`;

function chart(rows) {
  if (!rows || rows.length < 2) return '';
  const all = rows.map(r => r.giaTri), min = Math.min(...all), max = Math.max(...all);
  const W = 320, H = 70, x = i => (i * W) / (rows.length - 1), y = v => H - 4 - ((v - min) / (max - min || 1)) * (H - 8);
  return `<svg viewBox="0 0 ${W} ${H}"><polyline fill="none" stroke="#1d9e75" stroke-width="2" points="${rows.map((r, i) => x(i) + ',' + y(r.giaTri)).join(' ')}"/></svg>
    <div class="muted row"><span>${esc(rows[0].ngay)}</span><span>${esc(rows[rows.length - 1].ngay)}</span></div>`;
}

function canChuY(hs) {
  const out = [];
  hs.filter(h => h.pct <= NGUONG.lo).sort((a, b) => a.lai - b.lai)
    .forEach(h => out.push([h.ma, `Lỗ ${pct(h.pct)} so với vốn (${tr(h.lai)})`, 'down']));
  hs.filter(h => h.tyTrong >= NGUONG.tyTrong).forEach(h => out.push([h.ma, `Chiếm ${Math.round(h.tyTrong * 100)}% giá trị danh mục`, '']));
  const moc = Date.now() - NGUONG.coTucNgay * 864e5;
  data.coTuc.filter(r => ngay(r['Ngày nhận']).getTime() >= moc)
    .forEach(r => out.push([r['Mã'], `Cổ tức ${tr(num(r['Thực nhận']))} ngày ${r['Ngày nhận']}`, 'up']));
  return out;
}

function viewNay() {
  const hs = holdings(), giaTri = hs.reduce((s, h) => s + h.giaTri, 0), von = hs.reduce((s, h) => s + h.von, 0);
  const ls = data.lichSu || [], doi = ls.length > 1 ? ls[ls.length - 1].giaTri - ls[ls.length - 2].giaTri : null;
  const chu = canChuY(hs);
  return `<div class="seg">${NUT.map(([k, l]) => `<button type="button" data-cmd="${k}" ${dangChay ? 'disabled' : ''}>${dangChay === k ? 'Đang chạy…' : l}</button>`).join('')}</div>
    ${thongBao ? `<div class="card ${thongBao.ok ? '' : 'down'}">${esc(thongBao.msg)}</div>` : ''}
    <div class="card"><div class="muted">Giá trị danh mục</div><div class="big">${tr(giaTri)}</div>
      <div class="${dau(giaTri - von)}">${tr(giaTri - von)} (${pct(von ? (giaTri - von) / von : 0)}) so với vốn</div>
      ${doi === null ? '' : `<div class="muted">${doi > 0 ? '+' : ''}${tr(doi)} so với ngày ghi trước</div>`}${chart(ls)}</div>
    <h2>Cần chú ý (${chu.length})</h2>
    ${chu.map(c => tapCard(c[0], `<b>${esc(c[0])}</b> <span class="${c[2]}">${esc(c[1])}</span>`)).join('') || '<div class="card muted">Không có mục nào vượt ngưỡng.</div>'}
    <h2>Tổng kết</h2><div class="card">${data.tongQuan.filter(r => r['Màu'] !== undefined).slice(2, 6).map(r => line(r['Chỉ tiêu'], r['Giá trị'], mau(r['Màu']))).join('')}</div>`;
}

const NUT = [['layGia', 'Lấy giá'], ['lenhMoi', 'Lệnh mới'], ['capNhatApp', 'Làm mới']];
let dangChay = '', thongBao = null;

async function chayLenh(action) {
  if (dangChay) return;
  dangChay = action; thongBao = null; render();
  try {
    const { url, key } = cfg();
    const res = await fetch(url, { method: 'POST', body: JSON.stringify({ key, action }) });
    thongBao = await res.json();
  } catch (e) {
    console.error(e);
    thongBao = { ok: false, msg: 'Mất kết nối. Lệnh có thể vẫn đang chạy, đợi 1 phút rồi bấm Tải lại.' };
  }
  dangChay = ''; render();
  if (thongBao.ok) load();
}

function viewDanhMuc() {
  return '<div class="muted">Xếp theo tỷ trọng. Bấm vào mã để xem chi tiết.</div>' + holdings().map(h => tapCard(h.ma,
    `<div class="row"><b>${esc(h.ma)}</b><span class="${dau(h.lai)}">${pct(h.pct)}</span></div>${bar(h.tyTrong)}
     <div class="row muted"><span>${Math.round(h.tyTrong * 100)}% · ${tr(h.giaTri)}</span><span>${tr(h.lai)}</span></div>`)).join('');
}

function viewChiTiet() {
  const h = holdings().find(x => x.ma === sym);
  const loc = data.boLoc.find(r => r['Mã'] === sym);
  const lenh = data.lenh.filter(r => r['Mã'] === sym);
  const ct = data.coTuc.filter(r => r['Mã'] === sym);
  const canTang = h && h.gia ? h.hoaVon / h.gia - 1 : 0;
  return `<button type="button" id="back">‹ Quay lại</button>
    ${h ? `<div class="card"><div class="big">${esc(sym)} · ${nf(h.gia)}</div>
      <div class="${dau(h.lai)}">${pct(h.pct)} (${tr(h.lai)})</div>
      ${line('Số lượng', nf(h.sl))}${line('Giá vốn bình quân', nf(h.giaVon))}${line('Giá để hòa vốn (sau phí, thuế)', nf(h.hoaVon))}
      ${canTang > 0 ? line('Cần tăng để hòa vốn', pct(canTang)) : ''}${line('Tỷ trọng', Math.round(h.tyTrong * 100) + '%')}
      ${line('Cổ tức tiền đã nhận', tr(h.coTuc))}${loc ? line('Điểm bộ lọc', loc['TỔNG ĐIỂM'] + '/100') : ''}</div>`
    : `<div class="card"><div class="big">${esc(sym)}</div><div class="muted">Hiện không nắm giữ.</div></div>`}
    <h2>Lịch sử lệnh</h2>${lenh.map(r => item(r['Tiêu đề'], r['Mô tả'], r['Kết quả'], r['Màu'])).join('') || '<div class="card muted">Không có.</div>'}
    <h2>Cổ tức tiền</h2>${ct.map(r => item(r['Mã'], r['Mô tả'], r['Kết quả'], 'Lãi')).join('') || '<div class="card muted">Không có.</div>'}`;
}

const SUBS = [['lenh', 'Lệnh'], ['cotuc', 'Cổ tức'], ['ban', 'Đã bán']];
const LISTS = {
  lenh: () => data.lenh.slice(0, 50).map(r => item(r['Tiêu đề'], r['Mô tả'], r['Kết quả'], r['Màu'])).join(''),
  cotuc: () => data.coTuc.map(r => item(r['Mã'], r['Mô tả'], r['Kết quả'], 'Lãi')).join(''),
  ban: () => data.daBan.map(r => item(r['Mã'], r['Mô tả'], r['Kết quả'], r['Màu'])).join('')
};
const VIEWS = {
  nay: viewNay, dm: viewDanhMuc,
  ls: () => `<div class="seg">${SUBS.map(([k, l]) => `<button type="button" data-sub="${k}" class="${k === sub ? 'on' : ''}">${l}</button>`).join('')}</div>${LISTS[sub]()}`,
  loc: () => data.boLoc.slice(0, 30).map(r => item(r['Mã'], r['Chi tiết'], r['Kết quả'], '')).join('') +
    '<div class="muted">Bảng chấm điểm theo con số, không phải khuyến nghị mua/bán.</div>'
};

function setupForm(message) {
  $('tabs').innerHTML = '';
  $('main').innerHTML = `<div class="card"><form id="setup">
    ${message ? `<div class="down">${esc(message)}</div>` : ''}
    <input id="url" type="url" placeholder="Đường link API (…/exec)" autocomplete="off" required>
    <input id="key" type="password" placeholder="Khóa" autocomplete="off" required>
    <button class="primary" type="submit">Lưu và tải</button></form></div>`;
  $('url').value = cfg().url;
  $('setup').addEventListener('submit', e => {
    e.preventDefault();
    const url = $('url').value.trim();
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) return setupForm('Link phải có dạng https://script.google.com/macros/s/…/exec');
    localStorage.setItem('url', url);
    localStorage.setItem('key', $('key').value.trim());
    load();
  });
}

function render() {
  $('tabs').innerHTML = TABS.map(([k, l]) => `<button type="button" data-tab="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('');
  $('main').innerHTML = data ? (sym ? viewChiTiet() : VIEWS[tab]()) : '<div class="card muted">Chưa có dữ liệu.</div>';
}

async function load() {
  const { url, key } = cfg();
  if (!url || !key) return setupForm();
  if (loading) return;
  loading = true; $('sub').textContent = 'Đang tải…';
  try {
    // Không đặt header riêng: tránh preflight mà Apps Script không trả lời.
    const res = await fetch(url, { method: 'POST', body: JSON.stringify({ key, action: 'dashboard' }) });
    const out = await res.json();
    if (!out.ok) return setupForm(out.msg);
    data = out.data;
    $('sub').textContent = 'Tải lúc ' + new Date().toLocaleTimeString('vi-VN');
    render();
  } catch (e) {
    console.error(e);
    $('sub').textContent = 'Không tải được';
    if (!data) setupForm('Không kết nối được. Kiểm tra mạng và đường link.');
  } finally { loading = false; }
}

$('btnReload').addEventListener('click', load);
$('tabs').addEventListener('click', e => { const t = e.target.dataset.tab; if (t) { tab = t; sym = ''; render(); scrollTo(0, 0); } });
$('main').addEventListener('click', e => {
  const b = e.target.closest('[data-sym],[data-sub],[data-cmd],#back');
  if (!b) return;
  if (b.dataset.cmd) return chayLenh(b.dataset.cmd);
  if (b.id === 'back') sym = ''; else if (b.dataset.sym) sym = b.dataset.sym; else sub = b.dataset.sub;
  render(); scrollTo(0, 0);
});
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
load();
