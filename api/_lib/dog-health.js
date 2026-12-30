'use strict';
const health = require('../../public/health-core');

function normalizeDogs(dogs) {
  if (!Array.isArray(dogs) || dogs.length > 50) throw Error('Informe até 50 cães.');
  const ids = new Set();
  return dogs.map(dog => {
    if (!dog || typeof dog.id !== 'string' || !dog.id || dog.id.length > 100 || ids.has(dog.id)) throw Error('Identificador de cão inválido ou duplicado.');
    ids.add(dog.id);
    if (typeof dog.name !== 'string' || !dog.name.trim() || dog.name.length > 200) throw Error('Nome do cão inválido.');
    const records = dog.healthRecords || [];
    const weights = dog.weightHistory || [];
    if (!Array.isArray(records) || records.length > 1000 || !Array.isArray(weights) || weights.length > 2000) throw Error('Limite de registros do cartão excedido.');
    const healthRecords = records.map(health.record);
    const weightHistory = weights.map(health.weighIn);
    for (const list of [healthRecords, weightHistory]) {
      if (list.some(v => !v.id) || new Set(list.map(v => v.id)).size !== list.length) throw Error('Identificador de registro inválido ou duplicado.');
    }
    return { ...dog, weight: health.weight(dog.weight), healthRecords, weightHistory };
  });
}
function normalizeProducts(products) {
  if (!Array.isArray(products) || products.length > 500) throw Error('Informe até 500 produtos personalizados.');
  const normalized = products.map(health.product);
  if (normalized.some(p => !/^custom_[a-zA-Z0-9-]+$/.test(p.id)) || new Set(normalized.map(p => p.id)).size !== normalized.length) throw Error('Identificador de produto inválido ou duplicado.');
  const names = normalized.map(p => `${p.category}:${p.name}:${p.brand}`.toLocaleLowerCase('pt-BR'));
  if (new Set(names).size !== names.length) throw Error('Este produto e marca já estão cadastrados.');
  return normalized;
}
module.exports = { normalizeDogs, normalizeProducts };
