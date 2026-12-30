(function () {
  'use strict';
  const H = window.PataHealth;
  const catalog = window.PataHealthCatalog;
  const store = window.__PL_DOG_STORE;
  if (!H || !catalog || !store) return;
  const host = document.createElement('div');
  host.id = 'dogHealthCard';
  document.getElementById('dogNutritionResult').before(host);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const format = value => H.date(value).toLocaleDateString('pt-BR', { timeZone: 'UTC' });
  const kg = value => Number(value).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' kg';
  const units = { days: 'dias', weeks: 'semanas', months: 'meses', years: 'anos' };
  const uid = () => crypto.randomUUID();
  const $ = id => document.getElementById(id);
  let filter = 'all';
  let selectedId = null;
  let busy = false;

  function status(message, error = false) {
    const el = $('healthStatus');
    if (el) { el.textContent = message; el.dataset.state = error ? 'error' : 'ok'; }
  }
  function pending() {
    try { return Boolean(localStorage.getItem('patalingo_progress_pending_v1:' + window.__PL_CURRENT_USER?.id)); }
    catch (_) { return false; }
  }
  async function persist(message) {
    busy = true;
    host.querySelectorAll('button').forEach(b => { b.disabled = true; });
    status('Salvando na conta…');
    try {
      const ok = await store.save();
      if (window.__PL_RENDER_MY_DOG) window.__PL_RENDER_MY_DOG(); else render();
      status(ok ? message : 'Salvo apenas neste dispositivo. A sincronização com a conta falhou; use Tentar sincronizar.', !ok);
      return ok;
    } finally {
      busy = false;
      host.querySelectorAll('button').forEach(b => { b.disabled = false; });
    }
  }
  // Older doses of the same product remain in history but no longer create overdue reminders.
  function latestIds(records) {
    const map = new Map();
    records.forEach(r => {
      const key = r.category + ':' + (r.productId || r.product.trim().toLocaleLowerCase('pt-BR'));
      const prev = map.get(key);
      if (!prev || r.appliedOn >= prev.appliedOn) map.set(key, r);
    });
    return new Set([...map.values()].map(r => r.id));
  }
  function renderRecords(dog) {
    const records = dog.healthRecords || [];
    const latest = latestIds(records);
    const filtered = records.filter(r => filter === 'all' || r.category === filter).sort((a, b) => b.appliedOn.localeCompare(a.appliedOn));
    $('healthRecords').innerHTML = filtered.length ? filtered.map(r => {
      const s = latest.has(r.id) ? H.status(r.nextDue) : { label: 'Histórico · aplicação substituída', tone: '' };
      const product = catalog.find(p => p.id === r.productId);
      return `<article class="health-record">
        <div class="health-record-head"><div><span class="health-muted">${esc(H.categories[r.category])}</span><h4>${esc(r.product)}</h4></div><span class="health-badge ${s.tone}">${s.label}</span></div>
        <p>Aplicação: <strong>${format(r.appliedOn)}</strong> · Intervalo: ${r.duration} ${units[r.unit]} · Próxima: <strong>${format(r.nextDue)}</strong></p>
        ${r.weightKg ? `<p>Peso na aplicação: ${kg(r.weightKg)}</p>` : ''}
        ${r.batch || r.veterinarian ? `<p>${r.batch ? 'Lote: ' + esc(r.batch) : ''} ${r.veterinarian ? ' · Veterinário / CRMV: ' + esc(r.veterinarian) : ''}</p>` : ''}
        ${r.notes ? `<p>${esc(r.notes)}</p>` : ''}
        <div class="health-actions">${product ? `<a class="health-muted" href="${esc(product.source)}" target="_blank" rel="noopener noreferrer">Bula / fabricante ↗</a>` : '<span></span>'}
        <div><button type="button" class="btn btn-outline" data-health-edit="${esc(r.id)}">Editar</button> <button type="button" class="btn btn-outline" data-health-delete="${esc(r.id)}">Excluir</button></div></div>
      </article>`;
    }).join('') : '<p class="health-empty">Nenhuma aplicação nesta categoria. Registre o produto e a data para começar.</p>';
    host.querySelectorAll('[data-health-edit]').forEach(b => b.onclick = () => openEntry(dog.healthRecords.find(r => r.id === b.dataset.healthEdit)));
    host.querySelectorAll('[data-health-delete]').forEach(b => b.onclick = async () => {
      if (busy || !confirm('Excluir esta aplicação? A pesagem vinculada também será removida.')) return;
      dog.healthRecords = dog.healthRecords.filter(r => r.id !== b.dataset.healthDelete);
      dog.weightHistory = (dog.weightHistory || []).filter(w => w.sourceId !== b.dataset.healthDelete);
      updateCurrentWeight(dog);
      await persist('Aplicação excluída e alteração salva na conta.');
    });
  }
  function updateCurrentWeight(dog) {
    const history = [...(dog.weightHistory || [])].sort((a, b) => a.date.localeCompare(b.date));
    if (history.length) dog.weight = history[history.length - 1].kg;
    const input = $('dogWeight');
    if (input && $('dogEditId').value === dog.id) input.value = dog.weight;
  }
  function chart(history) {
    if (!history.length) return '<p class="health-empty">Registre o peso do dia para iniciar a evolução. O gráfico aparecerá aqui.</p>';
    const rows = [...history].sort((a, b) => a.date.localeCompare(b.date));
    const values = rows.map(r => r.kg), times = rows.map(r => H.date(r.date).getTime());
    const min = Math.max(0, Math.min(...values) - Math.max(0.5, (Math.max(...values) - Math.min(...values)) * .2));
    const max = Math.max(...values) + Math.max(.5, (Math.max(...values) - Math.min(...values)) * .2);
    const width = window.innerWidth <= 560 ? 380 : 700;
    const left = 55, right = width - 35;
    const x = i => times.length === 1 || times[times.length - 1] === times[0] ? (left + right) / 2 : left + (times[i] - times[0]) / (times[times.length - 1] - times[0]) * (right - left);
    const y = v => 200 - (v - min) / (max - min) * 160;
    const points = rows.map((r, i) => `${x(i)},${y(r.kg)}`).join(' ');
    const tickCount = Math.min(width < 500 ? 2 : 4, rows.length - 1);
    const ticks = Array.from({ length: tickCount + 1 }, (_, i) => Math.round(i / Math.max(1, tickCount) * (rows.length - 1)));
    return `<svg class="health-chart" viewBox="0 0 ${width} 250" role="img" aria-labelledby="weightChartTitle weightChartDesc">
      <title id="weightChartTitle">Evolução do peso em quilogramas</title><desc id="weightChartDesc">${rows.length} pesagens, de ${format(rows[0].date)} a ${format(rows[rows.length - 1].date)}. Os valores completos estão na tabela abaixo.</desc>
      ${[0,1,2,3,4].map(i => { const value = min + (max-min)*i/4; return `<line x1="${left}" y1="${y(value)}" x2="${right}" y2="${y(value)}" stroke="currentColor" opacity=".15"/><text x="45" y="${y(value)+4}" text-anchor="end">${value.toLocaleString('pt-BR',{maximumFractionDigits:1})}</text>`; }).join('')}
      <text x="15" y="20">kg</text>
      ${rows.length > 1 ? `<polyline points="${points}" fill="none" stroke="var(--blue)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
      ${rows.map((r,i) => `<circle class="weight-point" cx="${x(i)}" cy="${y(r.kg)}" r="5" tabindex="0" aria-label="${format(r.date)}: ${kg(r.kg)}"><title>${format(r.date)} · ${kg(r.kg)}</title></circle>`).join('')}
      ${ticks.map(i => `<text x="${x(i)}" y="235" text-anchor="middle">${format(rows[i].date)}</text>`).join('')}
    </svg>${rows.length === 1 ? '<p class="health-muted">Primeira pesagem registrada. Adicione outra data para formar a linha de evolução.</p>' : ''}`;
  }
  function renderWeights(dog) {
    const history = dog.weightHistory || [];
    $('healthChart').innerHTML = chart(history);
    const rows = [...history].sort((a, b) => b.date.localeCompare(a.date));
    $('healthWeightRows').innerHTML = rows.map(w => `<tr><td>${format(w.date)}</td><td>${kg(w.kg)}</td><td>${dog.healthRecords?.some(r => r.id === w.sourceId) ? 'Aplicação' : w.sourceId === 'profile' ? 'Cadastro do cão' : 'Pesagem'}</td><td><button type="button" class="btn btn-outline" data-weight-edit="${esc(w.id)}">Editar</button> <button type="button" class="btn btn-outline" data-weight-delete="${esc(w.id)}">Excluir</button></td></tr>`).join('');
    host.querySelectorAll('[data-weight-edit]').forEach(b => b.onclick = () => {
      const w = history.find(w => w.id === b.dataset.weightEdit);
      const linked = dog.healthRecords?.find(r => r.id === w.sourceId);
      if (linked) return openEntry(linked);
      $('healthWeightId').value = w.id; $('healthWeightDate').value = w.date; $('healthWeightKg').value = w.kg;
      $('healthWeightKg').focus();
    });
    host.querySelectorAll('[data-weight-delete]').forEach(b => b.onclick = async () => {
      if (busy || !confirm('Excluir esta pesagem?')) return;
      const w = history.find(w => w.id === b.dataset.weightDelete);
      const linked = dog.healthRecords?.find(r => r.id === w.sourceId);
      if (linked) linked.weightKg = null;
      dog.weightHistory = history.filter(w => w.id !== b.dataset.weightDelete);
      updateCurrentWeight(dog);
      await persist('Pesagem excluída e alteração salva na conta.');
    });
  }
  function render() {
    const dog = store.getActiveDog();
    if (!dog) { host.innerHTML = '<div class="dog-card health-card"><p class="health-kicker">SAÚDE DO SEU CÃO</p><h2>Cartão de vacinação</h2><p class="health-muted">Cadastre e salve um cão acima para criar seu cartão e acompanhar o peso.</p></div>'; return; }
    if (selectedId !== dog.id) { filter = 'all'; selectedId = dog.id; }
    const records = dog.healthRecords || [];
    const latest = latestIds(records);
    const upcoming = records.filter(r => latest.has(r.id)).sort((a,b) => a.nextDue.localeCompare(b.nextDue));
    const history = [...(dog.weightHistory || [])].sort((a,b) => a.date.localeCompare(b.date));
    const current = history[history.length-1];
    const created = Boolean(dog.healthCardCreatedAt || records.length || history.length);
    host.innerHTML = `<section class="dog-card health-card" aria-label="Cartão de saúde de ${esc(dog.name)}">
      <div class="health-header"><div><p class="health-kicker">CUIDADO QUE ACOMPANHA CADA FASE</p><h2>Cartão de vacinação · ${esc(dog.name)}</h2><p class="health-muted">Vacinas, proteção contra parasitas e evolução do peso em um só lugar.</p></div>
        <button type="button" class="btn btn-blue" id="healthNew">${created ? '+ Registrar aplicação' : 'Criar cartão de vacinação'}</button></div>
      <p id="healthStatus" class="health-status" role="status" aria-live="polite">${pending() ? 'Há alterações aguardando sincronização com a conta.' : ''}</p>
      <button type="button" id="healthRetry" class="btn btn-outline${pending() ? '' : ' hidden'}">Tentar sincronizar</button>
      <div class="${created ? '' : 'hidden'}" id="healthContent">
        <div class="health-stats"><div class="health-stat"><span>APLICAÇÕES REGISTRADAS</span><strong>${records.length}</strong></div><div class="health-stat"><span>PRÓXIMA DATA / PENDÊNCIA</span><strong>${upcoming.length ? format(upcoming[0].nextDue) : 'Nenhuma'}</strong></div><div class="health-stat"><span>ÚLTIMO PESO REGISTRADO</span><strong>${current ? kg(current.kg) : 'Sem pesagem'}</strong></div></div>
        <div class="health-note">Os intervalos são lembretes editáveis conforme bula e orientação veterinária. Vacinas podem exigir várias doses iniciais; vermífugos não oferecem proteção contínua por todo o intervalo. A validade da embalagem deve ser conferida no rótulo. Este registro pessoal não substitui o comprovante assinado pelo veterinário.</div>
        <form id="healthEntryForm" class="health-form hidden">
          <h3 id="healthEntryTitle">Registrar aplicação</h3><input type="hidden" id="healthEntryId"><input type="hidden" id="healthEntryDog">
          <div class="health-fields">
            <div class="form-group"><label class="form-label" for="healthCategory">Categoria</label><select class="form-select" id="healthCategory">${Object.entries(H.categories).map(([key,label]) => `<option value="${key}">${label}</option>`).join('')}</select></div>
            <div class="form-group"><label class="form-label" for="healthProduct">Produto / vacina</label><select class="form-select" id="healthProduct"></select></div>
            <div class="form-group health-wide hidden" id="healthCustomWrap"><label class="form-label" for="healthCustom">Nome do produto</label><input class="form-input" id="healthCustom" maxlength="200"></div>
            <div class="form-group" id="healthStageWrap"><label class="form-label" for="healthStage">Etapa da vacinação</label><select class="form-select" id="healthStage"><option value="">Selecione a etapa</option><option value="primary">Esquema inicial / filhote</option><option value="booster">Reforço após esquema completo</option><option value="custom">Outro protocolo prescrito</option></select></div>
            <div class="form-group"><label class="form-label" for="healthApplied">Data da aplicação / colocação</label><input class="form-input" type="date" id="healthApplied" required max="${H.today()}"></div>
            <div class="form-group"><label class="form-label" for="healthDuration">Tempo de efeito / intervalo até próxima aplicação</label><input class="form-input" type="number" id="healthDuration" min="1" max="3650" step="1" required></div>
            <div class="form-group"><label class="form-label" for="healthUnit">Unidade do intervalo</label><select class="form-select" id="healthUnit">${Object.entries(units).map(([key,label]) => `<option value="${key}">${label}</option>`).join('')}</select></div>
            <div class="health-wide health-note" id="healthProductHint"></div>
            <output class="health-wide health-next" id="healthNext" aria-live="polite">Próxima aplicação: informe a data e o intervalo.</output>
            <div class="form-group"><label class="form-label" for="healthEntryWeight">Peso no dia da aplicação (kg, opcional)</label><input class="form-input" id="healthEntryWeight" type="number" min="0.1" max="150" step="0.01" placeholder="Ex.: 12,50"></div>
            <div class="form-group"><label class="form-label" for="healthBatch">Lote (opcional)</label><input class="form-input" id="healthBatch" maxlength="100"></div>
            <div class="form-group health-wide"><label class="form-label" for="healthVet">Veterinário / CRMV (opcional)</label><input class="form-input" id="healthVet" maxlength="200"></div>
            <div class="form-group health-wide"><label class="form-label" for="healthNotes">Observações (opcional)</label><textarea class="form-input" id="healthNotes" maxlength="1000" rows="2"></textarea></div>
          </div><p class="health-status" id="healthEntryError" role="alert"></p>
          <div class="health-actions"><button class="btn btn-blue" type="submit">Salvar aplicação</button><button class="btn btn-outline" id="healthCancel" type="button">Cancelar</button></div>
        </form>
        <div class="health-filters" aria-label="Filtrar aplicações">${[['all','Todas'],...Object.entries(H.categories)].map(([key,label]) => `<button class="btn ${key === filter ? 'btn-blue' : 'btn-outline'}" type="button" data-health-filter="${key}" aria-pressed="${key === filter}">${label}</button>`).join('')}</div>
        <div id="healthRecords"></div>
        <section class="health-weight"><h3>Evolução do peso</h3><p class="health-muted">Registre a data e o peso medido. O gráfico posiciona as pesagens pelo tempo real entre elas.</p>
          <form id="healthWeightForm" class="health-fields"><input type="hidden" id="healthWeightId"><div class="form-group"><label class="form-label" for="healthWeightDate">Data da pesagem</label><input class="form-input" type="date" id="healthWeightDate" value="${H.today()}" max="${H.today()}" required></div><div class="form-group"><label class="form-label" for="healthWeightKg">Peso do dia (kg)</label><input class="form-input" type="number" id="healthWeightKg" min="0.1" max="150" step="0.01" required placeholder="Ex.: 12,50"></div><div class="health-actions health-wide"><button class="btn btn-blue" type="submit">Salvar pesagem</button><button class="btn btn-outline" type="reset">Limpar</button></div><p id="healthWeightError" class="health-status health-wide" role="alert"></p></form>
          <div id="healthChart"></div><details class="health-table-wrap"><summary>Ver histórico de pesagens (${history.length})</summary><table class="health-table"><thead><tr><th>Data</th><th>Peso</th><th>Origem</th><th>Ações</th></tr></thead><tbody id="healthWeightRows"></tbody></table></details>
        </section>
        <details class="health-reference"><summary>Consultar intervalos e fontes dos fabricantes</summary><p class="health-muted">Pesquisa em 30/12/2026. Os intervalos variam conforme apresentação, parasita, idade e protocolo. Confirme a bula do produto usado.</p><ul>${catalog.map(p => `<li><strong>${esc(p.name)}</strong> · ${p.duration} ${units[p.unit]}<br>${esc(p.note)} <a href="${esc(p.source)}" target="_blank" rel="noopener noreferrer">Fonte do fabricante ↗</a></li>`).join('')}</ul></details>
      </div></section>`;
    $('healthNew').onclick = async () => {
      if (busy) return;
      if (!created) { dog.healthCardCreatedAt = new Date().toISOString(); await persist('Cartão criado e salvo na conta.'); }
      openEntry();
    };
    $('healthRetry').onclick = () => { if (!busy) persist('Dados sincronizados com a conta.'); };
    host.querySelectorAll('[data-health-filter]').forEach(b => b.onclick = () => {
      filter = b.dataset.healthFilter;
      host.querySelectorAll('[data-health-filter]').forEach(x => { const active = x === b; x.className = 'btn ' + (active ? 'btn-blue' : 'btn-outline'); x.setAttribute('aria-pressed', String(active)); });
      renderRecords(dog);
    });
    $('healthCategory').onchange = () => populateProducts();
    $('healthProduct').onchange = () => productHint(true);
    $('healthStage').onchange = () => productHint(true);
    ['healthApplied','healthDuration','healthUnit'].forEach(id => $(id).oninput = preview);
    $('healthCancel').onclick = () => { $('healthEntryForm').classList.add('hidden'); $('healthNew').focus(); };
    $('healthEntryForm').onsubmit = saveEntry;
    $('healthWeightForm').onsubmit = saveWeight;
    $('healthWeightForm').onreset = () => { $('healthWeightId').value = ''; $('healthWeightError').textContent = ''; };
    renderRecords(dog);
    renderWeights(dog);
  }
  function populateProducts() {
    const category = $('healthCategory').value;
    $('healthProduct').innerHTML = '<option value="">Selecione o produto</option>' + catalog.filter(p => p.category === category).map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('') + '<option value="custom">Outro produto / protocolo</option>';
    $('healthStageWrap').classList.toggle('hidden', category !== 'vaccine');
    $('healthStage').required = category === 'vaccine';
    productHint(true);
  }
  function productHint(fill) {
    const selected = catalog.find(p => p.id === $('healthProduct').value);
    const custom = $('healthProduct').value === 'custom';
    const initial = $('healthCategory').value === 'vaccine' && $('healthStage').value !== 'booster';
    $('healthCustomWrap').classList.toggle('hidden', !custom);
    $('healthCustom').required = custom;
    $('healthProduct').required = true;
    $('healthProductHint').innerHTML = selected ? `${esc(selected.note)} <a href="${esc(selected.source)}" target="_blank" rel="noopener noreferrer">Conferir fonte ↗</a>${initial ? '<br><strong>Para esquema inicial ou outro protocolo, informe o intervalo prescrito. O reforço anual não será preenchido automaticamente.</strong>' : ''}` : 'Informe o intervalo de reaplicação indicado na bula ou pelo médico-veterinário.';
    if (fill) {
      $('healthDuration').value = selected && !initial ? selected.duration : '';
      $('healthUnit').value = selected && !initial ? selected.unit : 'days';
    }
    preview();
  }
  function preview() {
    try { $('healthNext').textContent = 'Próxima aplicação: ' + format(H.nextDate($('healthApplied').value, $('healthDuration').value, $('healthUnit').value)); }
    catch (_) { $('healthNext').textContent = 'Próxima aplicação: informe a data e o intervalo.'; }
  }
  function openEntry(record) {
    $('healthEntryForm').reset();
    $('healthEntryTitle').textContent = record ? 'Editar aplicação' : 'Registrar aplicação';
    $('healthEntryError').textContent = '';
    $('healthEntryId').value = record?.id || '';
    $('healthEntryDog').value = store.getActiveDog().id;
    $('healthCategory').value = record?.category || 'vaccine';
    $('healthStage').value = record?.stage || '';
    populateProducts();
    $('healthApplied').value = record?.appliedOn || H.today();
    if (record) {
      $('healthProduct').value = catalog.some(p => p.id === record.productId) ? record.productId : 'custom';
      $('healthCustom').value = record.product;
      productHint(false);
      $('healthDuration').value = record.duration; $('healthUnit').value = record.unit;
      $('healthEntryWeight').value = record.weightKg ?? ''; $('healthBatch').value = record.batch;
      $('healthVet').value = record.veterinarian; $('healthNotes').value = record.notes;
    }
    preview();
    $('healthEntryForm').classList.remove('hidden');
    $('healthEntryForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('healthCategory').focus({ preventScroll: true });
  }
  async function saveEntry(event) {
    event.preventDefault();
    if (busy) return;
    const dog = store.getActiveDog();
    if (!dog || dog.id !== $('healthEntryDog').value) return;
    try {
      const product = catalog.find(p => p.id === $('healthProduct').value);
      const record = H.record({ id: $('healthEntryId').value || uid(), category: $('healthCategory').value,
        product: product?.name || $('healthCustom').value, productId: product?.id || '', stage: $('healthStage').value,
        appliedOn: $('healthApplied').value, duration: $('healthDuration').value, unit: $('healthUnit').value,
        weightKg: $('healthEntryWeight').value, batch: $('healthBatch').value, veterinarian: $('healthVet').value, notes: $('healthNotes').value });
      dog.healthRecords ||= [];
      const idx = dog.healthRecords.findIndex(r => r.id === record.id);
      if (idx < 0) dog.healthRecords.push(record); else dog.healthRecords[idx] = record;
      dog.weightHistory = (dog.weightHistory || []).filter(w => w.sourceId !== record.id);
      if (record.weightKg) dog.weightHistory.push(H.weighIn({ id: uid(), date: record.appliedOn, kg: record.weightKg, sourceId: record.id }));
      updateCurrentWeight(dog);
      await persist('Aplicação e próxima data salvas na conta.');
    } catch (err) { $('healthEntryError').textContent = err.message; }
  }
  async function saveWeight(event) {
    event.preventDefault();
    if (busy) return;
    const dog = store.getActiveDog();
    try {
      const id = $('healthWeightId').value || uid();
      const previous = dog.weightHistory?.find(w => w.id === id);
      const w = H.weighIn({ id, date: $('healthWeightDate').value, kg: $('healthWeightKg').value, sourceId: previous?.sourceId || '' });
      dog.weightHistory ||= [];
      const idx = dog.weightHistory.findIndex(x => x.id === id);
      if (idx < 0) dog.weightHistory.push(w); else dog.weightHistory[idx] = w;
      dog.healthCardCreatedAt ||= new Date().toISOString();
      updateCurrentWeight(dog);
      await persist('Pesagem salva na conta e gráfico atualizado.');
    } catch (err) { $('healthWeightError').textContent = err.message; }
  }
  window.__PL_RENDER_HEALTH = render;
  window.addEventListener('patalingo-sync', event => {
    if (event.detail.userId !== window.__PL_CURRENT_USER?.id) return;
    if (!event.detail.ok) status('Sincronização pendente: ' + event.detail.message, true);
    else if (!busy && !pending()) status('Dados sincronizados com a conta.');
    $('healthRetry')?.classList.toggle('hidden', !pending());
  });
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { const dog = store.getActiveDog(); if (dog && $('healthChart')) renderWeights(dog); }, 120);
  });
  render();
})();
