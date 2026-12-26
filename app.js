'use strict';
const $ = id => document.getElementById(id);
const TABS = [['tong', 'Tổng quan'], ['giu', 'Đang giữ'], ['lenh', 'Lệnh'], ['cotuc', 'Cổ tức'], ['ban', 'Đã bán'], ['loc', 'Bộ lọc']];
let data = null, tab = 'tong', loading = false;

/* Mọi chữ lấy từ Sheet đều đi qua esc() trước khi đưa vào trang. */
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mau = m => m === 'Lãi' ? 'up' : m === 'Lỗ' ? 'down' : '';
const cfg = () => ({ url: localStorage.getItem('url') || '', key: localStorage.getItem('key') || '' });

const item = (title, sub, result, color, value) => `<div class="card"><div class="row">
  <div><b>${esc(title)}</b><div class="muted">${esc(sub)}</div></div>
  <div class="right">${value ? `<b>${esc(value)}</b>` : ''}<div class="${mau(color)}">${esc(result)}</div></div></div></div>`;

function chart(rows) {
  if (!rows || rows.length < 2) return '<div class="card muted">Cần ít nhất 2 ngày dữ liệu để vẽ biểu đồ.</div>';
  const all = rows.flatMap(r => [r.von, r.giaTri]), min = Math.min(...all), max = Math.max(...all);
  const W = 320, H = 140, x = i => (i * W) / (rows.length - 1), y = v => H - 6 - ((v - min) / (max - min || 1)) * (H - 12);
  const line = (k, color) => `<polyline fill="none" stroke="${color}" stroke-width="2" points="${rows.map((r, i) => x(i) + ',' + y(r[k])).join(' ')}"/>`;
  return `<div class="card"><div class="muted">Vốn (xám) và giá trị (xanh), ${esc(rows[0].ngay)} – ${esc(rows[rows.length - 1].ngay)}</div>
    <svg viewBox="0 0 ${W} ${H}">${line('von', '#93a0b0')}${line('giaTri', '#1f8fd8')}</svg></div>`;
}

const VIEWS = {
  tong: d => d.tongQuan.map(r => `<div class="card"><div class="muted">${esc(r['Chỉ tiêu'])}</div>
      <div class="big ${mau(r['Màu'])}">${esc(r['Giá trị'])}</div><div class="muted">${esc(r['Ghi chú'])}</div></div>`).join('') + chart(d.lichSu),
  giu: d => d.dangGiu.map(r => item(r['Mã'], r['Mô tả'], r['Kết quả'], r['Màu'], r['Tiêu đề'])).join(''),
  lenh: d => d.lenh.slice(0, 50).map(r => item(r['Tiêu đề'], r['Mô tả'], r['Kết quả'], r['Màu'])).join(''),
  cotuc: d => d.coTuc.map(r => item(r['Mã'], r['Mô tả'], r['Kết quả'], 'Lãi')).join(''),
  ban: d => d.daBan.map(r => item(r['Mã'], r['Mô tả'], r['Kết quả'], r['Màu'])).join(''),
  loc: d => d.boLoc.slice(0, 30).map(r => item(r['Mã'], r['Chi tiết'], r['Kết quả'], '')).join('') +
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
  $('main').innerHTML = (data && VIEWS[tab](data)) || '<div class="card muted">Chưa có dữ liệu.</div>';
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
    $('sub').textContent = 'Không tải được';
    if (!data) setupForm('Không kết nối được. Kiểm tra mạng và đường link.');
  } finally { loading = false; }
}

$('btnReload').addEventListener('click', load);
$('tabs').addEventListener('click', e => { const t = e.target.dataset.tab; if (t) { tab = t; render(); scrollTo(0, 0); } });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
load();
