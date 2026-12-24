import { supabase } from '../../services/supabaseClient.js';
import { fetchProducts } from '../../services/products.js';
import { fetchTeamsAll } from '../../services/teams.js';
import { fetchAll } from '../../utils/fetchAll.js';
import { entryValue } from '../../utils/value.js';
import { formatDate } from '../../utils/date.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const inr = n => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
const fmt = n => (Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

export async function renderProductHistory(root, opts = {}) {
  const money = opts.money !== false;
  const [products, teams] = await Promise.all([fetchProducts(), fetchTeamsAll()]);
  const T = new Map((teams || []).map(t => [t.id, t.name || 'Team ' + t.team_number]));
  root.innerHTML = `
    <div class="card" style="padding:14px;margin-bottom:12px;">
      <input id="ph-q" type="search" placeholder="🔍 Search a product…" autocomplete="off" style="width:100%;padding:12px;border:1px solid var(--border);border-radius:10px;font-size:15px;">
      <div id="ph-list" style="margin-top:10px;"></div>
    </div>
    <div id="ph-out"></div>`;
  const q = document.getElementById('ph-q'), list = document.getElementById('ph-list'), out = document.getElementById('ph-out');

  function showList() {
    const s = q.value.trim().toLowerCase();
    if (!s) { list.innerHTML = '<div style="color:var(--ink-dim);font-size:13px;">Type a product name, then tap it to see every time it was made.</div>'; return; }
    const hits = products.filter(p => p.name.toLowerCase().includes(s)).slice(0, 30);
    list.innerHTML = hits.length
      ? hits.map(p => `<button type="button" class="ph-hit" data-id="${p.id}" style="display:block;width:100%;text-align:left;padding:10px 12px;margin-bottom:6px;border:1px solid var(--border);border-radius:8px;background:#fff;font-size:14px;font-weight:600;cursor:pointer;">${esc(p.name)}</button>`).join('')
      : '<div style="color:var(--ink-dim);font-size:13px;">No product matches.</div>';
    list.querySelectorAll('.ph-hit').forEach(b => { b.onclick = () => show(products.find(p => String(p.id) === b.dataset.id)); });
  }
  q.addEventListener('input', showList);
  showList();

  async function show(p) {
    if (!p) return;
    list.innerHTML = ''; q.value = p.name;
    out.innerHTML = '<div class="state-msg">Loading…</div>';
    const { data, error } = await fetchAll(() => supabase.from('production_log').select('id,team_id,quantity,weight,production_date,production_time').eq('product_id', p.id).order('production_date', { ascending: false }).order('id', { ascending: false }));
    if (error) { out.innerHTML = `<div class="state-msg" style="color:var(--red);">${esc(error.message)}</div>`; return; }
    const rows = data || [];
    const units = rows.reduce((s, r) => s + Number(r.quantity || 0), 0), kg = rows.reduce((s, r) => s + Number(r.weight || 0), 0);
    const val = rows.reduce((s, r) => s + entryValue(r.quantity, r.weight, p), 0);
    const days = new Set(rows.map(r => r.production_date)).size;
    out.innerHTML = `<div class="card" style="padding:14px;">
      <div style="font-size:17px;font-weight:700;margin-bottom:4px;">${esc(p.name)}</div>
      <div style="font-size:13px;color:var(--ink-dim);margin-bottom:12px;">Made <b>${rows.length}</b> time${rows.length === 1 ? '' : 's'} on <b>${days}</b> day${days === 1 ? '' : 's'} · <b>${fmt(units)}</b> pcs · <b>${fmt(kg)}</b> kg ${money ? ` · <b>${inr(val)}</b>` : ''}</div>
      <div style="overflow-x:auto;"><table class="data-table" style="width:100%;border-collapse:collapse;font-size:13px;">
        <thead><tr><th style="text-align:left;padding:6px;">Date</th><th style="text-align:left;padding:6px;">Team</th><th style="text-align:right;padding:6px;">Qty</th><th style="text-align:right;padding:6px;">Kg</th>${money ? '<th style="text-align:right;padding:6px;">Value</th>' : ''}</tr></thead>
        <tbody>${rows.length ? rows.map(r => `<tr style="border-top:1px solid var(--border);"><td style="padding:7px 6px;">${esc(formatDate(r.production_date))}${r.production_time ? `<small style="color:var(--ink-dim);"> ${esc(r.production_time)}</small>` : ''}</td><td style="padding:7px 6px;">${esc(T.get(r.team_id) || '—')}</td><td style="text-align:right;padding:7px 6px;font-weight:600;">${fmt(r.quantity)}</td><td style="text-align:right;padding:7px 6px;">${fmt(r.weight)}</td>${money ? `<td style="text-align:right;padding:7px 6px;">${inr(entryValue(r.quantity, r.weight, p))}</td>` : ''}</tr>`).join('') : '<tr><td colspan="${money ? 5 : 4}" style="text-align:center;padding:18px;color:var(--ink-dim);">Never made yet</td></tr>'}</tbody>
      </table></div></div>`;
  }
}
