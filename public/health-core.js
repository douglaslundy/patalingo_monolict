(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PataHealth = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const categories = { vaccine: 'Vacina', dewormer: 'Vermífugo', collar: 'Coleira', antiparasitic: 'Antiparasitário' };
  function today() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function date(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw Error('Informe uma data válida.');
    const d = new Date(value + 'T12:00:00Z');
    if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0, 10) !== value) throw Error('Informe uma data válida.');
    return d;
  }
  function nextDate(appliedOn, amount, unit) {
    const d = date(appliedOn);
    const n = Number(amount);
    if (!Number.isInteger(n) || n < 1 || n > 3650 || !['days', 'weeks', 'months', 'years'].includes(unit)) throw Error('Informe um intervalo inteiro positivo em dias, semanas, meses ou anos.');
    if (unit === 'days' || unit === 'weeks') d.setUTCDate(d.getUTCDate() + n * (unit === 'weeks' ? 7 : 1));
    else {
      const day = d.getUTCDate();
      d.setUTCDate(1);
      d.setUTCMonth(d.getUTCMonth() + n * (unit === 'years' ? 12 : 1));
      const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
      d.setUTCDate(Math.min(day, end));
    }
    if (d.getUTCFullYear() > 9999) throw Error('Intervalo muito longo.');
    return d.toISOString().slice(0, 10);
  }
  function text(v, max = 200) { return String(v || '').trim().slice(0, max); }
  function weight(value) {
    const kg = Number(value);
    if (!Number.isFinite(kg) || kg < 0.1 || kg > 150) throw Error('Informe um peso entre 0,1 e 150 kg.');
    return Math.round(kg * 100) / 100;
  }
  function interval(product, stage = 'booster') {
    const primary = product.category === 'vaccine' && stage === 'primary';
    const duration = primary ? (product.primaryDuration ?? product.duration) : product.duration;
    const unit = primary ? (product.primaryUnit || product.unit) : product.unit;
    nextDate('2026-01-01', duration, unit);
    return { duration: Number(duration), unit };
  }
  function product(value) {
    if (!value || !Object.hasOwn(categories, value.category) || !text(value.name) || !text(value.brand)) throw Error('Informe categoria, nome e marca do produto.');
    const standard = interval(value);
    const initial = interval(value, 'primary');
    return { id: text(value.id, 100), category: value.category, name: text(value.name), brand: text(value.brand, 100),
      ...standard, primaryDuration: initial.duration, primaryUnit: initial.unit, note: text(value.note, 1000), custom: true };
  }
  function record(value) {
    if (!value || !Object.hasOwn(categories, value.category) || !text(value.product)) throw Error('Informe a categoria e o produto.');
    date(value.appliedOn);
    if (value.appliedOn > today()) throw Error('A aplicação não pode estar no futuro.');
    return {
      id: text(value.id, 100), category: value.category, product: text(value.product),
      productId: text(value.productId, 100), brand: text(value.brand, 100), appliedOn: value.appliedOn,
      duration: Number(value.duration), unit: value.unit,
      nextDue: nextDate(value.appliedOn, value.duration, value.unit),
      weightKg: value.weightKg === '' || value.weightKg == null ? null : weight(value.weightKg),
      batch: text(value.batch, 100), veterinarian: text(value.veterinarian), notes: text(value.notes, 1000),
      stage: ['primary', 'booster', 'custom'].includes(value.stage) ? value.stage : 'custom',
    };
  }
  function weighIn(value) {
    date(value.date);
    if (value.date > today()) throw Error('A pesagem não pode estar no futuro.');
    return { id: text(value.id, 100), date: value.date, kg: weight(value.kg), sourceId: text(value.sourceId, 100) };
  }
  function status(nextDue, reference = today()) {
    const days = Math.round((date(nextDue) - date(reference)) / 86400000);
    return { days, label: days < 0 ? 'Atrasada' : days === 0 ? 'Hoje' : days <= 30 ? 'Nos próximos 30 dias' : 'Agendada', tone: days < 0 ? 'late' : days <= 30 ? 'soon' : 'scheduled' };
  }
  return { categories, today, date, nextDate, record, weighIn, weight, status, interval, product };
});
