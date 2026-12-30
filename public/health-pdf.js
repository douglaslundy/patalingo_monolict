(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('jspdf').jsPDF, require('./health-core'));
  else root.PataHealthPDF = factory(root.jspdf.jsPDF, root.PataHealth);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (jsPDF, H) {
  'use strict';
  const units = { days: 'dias', weeks: 'semanas', months: 'meses', years: 'anos' };
  const stages = { primary: 'Esquema inicial / filhote', booster: 'Reforço', custom: 'Outro protocolo' };
  // Standard PDF fonts support Portuguese and Windows Latin characters.
  const clean = value => String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[\u2010-\u2015]/g, '-').replace(/\u2026/g, '...');
  const date = value => value ? H.date(value).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : 'Não informado';
  const kg = value => Number(value).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' kg';

  function build(dog, user = {}, options = {}) {
    if (!dog) throw Error('Selecione um cão cadastrado.');
    const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true, putOnlyUsedFonts: true });
    doc.setProperties({ title: 'Cartão de saúde - ' + clean(dog.name), author: 'PataLingo', subject: 'Vacinas, antiparasitários e histórico de peso' });
    const margin = 15, width = 180, bottom = 275;
    let y = 0;
    function font(size = 10, bold = false, color = [36, 50, 65]) { doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(...color); }
    function pageHeader(first = false) {
      doc.setFillColor(12, 111, 108); doc.rect(0, 0, 210, first ? 33 : 22, 'F');
      font(first ? 20 : 13, true, [255,255,255]); doc.text(first ? 'CARTÃO DE SAÚDE' : 'PataLingo - Cartão de saúde', margin, first ? 15 : 10);
      font(9, false, [222,245,242]); doc.text(first ? 'PataLingo | Vacinas, cuidados preventivos e peso' : clean(dog.name).slice(0,85), margin, first ? 24 : 16);
      y = first ? 43 : 32;
    }
    function ensure(height) { if (y + height > bottom) { doc.addPage(); pageHeader(); return true; } return false; }
    function text(value, { bold = false, size = 9, color = [36,50,65], indent = 0, gap = 2 } = {}) {
      font(size, bold, color);
      const lines = doc.splitTextToSize(clean(value), width - indent);
      for (const line of lines) { ensure(4.8); font(size, bold, color); doc.text(line, margin + indent, y); y += 4.8; }
      y += gap;
    }
    function section(title, followingHeight = 30) {
      ensure(12 + followingHeight); y += 2;
      doc.setDrawColor(190,220,217); doc.line(margin, y - 4, 195, y - 4);
      text(title, { size: 12, bold: true, color: [12,111,108], gap: 3 });
    }
    pageHeader(true);
    text(dog.name, { size: 18, bold: true, gap: 4 });
    text('Raça: ' + (dog.breed || dog.breed_name || 'Não informada'));
    text('Nascimento: ' + date(dog.dob) + '     Peso atual cadastrado: ' + kg(dog.weight ?? dog.weight_kg ?? 0));
    const condition = { neutered: 'Castrado(a)', intact: 'Não castrado(a)', overweight: 'Controle de sobrepeso' };
    const climate = { normal: 'Clima ameno / rotina normal', hot: 'Calor intenso', cold: 'Frio / inverno ao ar livre' };
    text('Condição: ' + (condition[dog.neuter] || dog.neuter || 'Não informada'));
    text('Rotina: ' + (climate[dog.climate] || dog.climate || 'Não informada'));
    text('Identificação do animal: ' + dog.id, { size: 8, color: [100,112,122] });
    section('TUTOR E EMISSÃO');
    text('Tutor: ' + (user.name || 'Não informado'), { bold: true });
    text('E-mail: ' + (user.email || 'Não informado') + '     CPF: ' + (user.cpf || 'Não informado'));
    text('Emitido em: ' + new Date().toLocaleString('pt-BR'));
    text(options.pending ? 'ATENÇÃO: há alterações locais ainda não sincronizadas. Este PDF inclui os dados preenchidos neste dispositivo.' : 'Registro pessoal exportado a partir dos dados da conta.', { color: options.pending ? [155,70,10] : [100,112,122], size: 8 });
    text('Este cartão não substitui o comprovante assinado pelo médico-veterinário. As datas são lembretes conforme os intervalos registrados.', { size: 8, color: [100,112,122] });

    const records = dog.healthRecords || [];
    const latest = new Map();
    records.forEach(r => { const key = r.category + ':' + (r.productId || r.product.trim().toLocaleLowerCase('pt-BR')); const prev = latest.get(key); if (!prev || r.appliedOn >= prev.appliedOn) latest.set(key, r); });
    const latestIds = new Set([...latest.values()].map(r => r.id));
    for (const [category, title] of Object.entries(H.categories)) {
      section({ vaccine: 'VACINAS', dewormer: 'VERMÍFUGOS', collar: 'COLEIRAS', antiparasitic: 'ANTIPARASITÁRIOS' }[category]);
      const list = records.filter(r => r.category === category).sort((a,b) => b.appliedOn.localeCompare(a.appliedOn));
      if (!list.length) { text('Nenhum registro nesta categoria.', { color: [100,112,122] }); continue; }
      for (let index = 0; index < list.length; index++) {
        const r = list[index];
        ensure(30);
        text(`${index + 1}. ${r.product}`, { bold: true, size: 11 });
        if (r.brand) text('Marca / fabricante: ' + r.brand);
        text(`Aplicação: ${date(r.appliedOn)}     Próxima aplicação: ${date(r.nextDue)}`, { bold: true });
        text(`Intervalo: ${r.duration} ${units[r.unit]}     Peso na aplicação: ${r.weightKg ? kg(r.weightKg) : 'Não registrado'}`);
        const status = latestIds.has(r.id) ? H.status(r.nextDue).label : 'Histórico - aplicação substituída';
        text('Situação: ' + status + (category === 'vaccine' ? '     Etapa: ' + (stages[r.stage] || 'Não informada') : ''), { size: 8 });
        text('Lote: ' + (r.batch || 'Não informado'));
        text('Veterinário / CRMV: ' + (r.veterinarian || 'Não informado'));
        text('Observações: ' + (r.notes || 'Nenhuma'), { size: 9 });
        const p = options.products?.find(p => p.id === r.productId);
        if (p?.source) {
          ensure(7); font(8, false, [12,111,108]);
          doc.textWithLink('Consultar referência do fabricante', margin, y, { url: p.source }); y += 7;
        }
        y += 3;
      }
    }

    const weights = [...(dog.weightHistory || [])].sort((a,b) => a.date.localeCompare(b.date));
    section('EVOLUÇÃO DO PESO', weights.length ? 100 : 12);
    if (!weights.length) text('Nenhuma pesagem registrada.');
    else {
      ensure(90);
      const x0 = 33, x1 = 190, top = y + 6, base = y + 61;
      const values = weights.map(w => Number(w.kg)), timestamps = weights.map(w => H.date(w.date).getTime());
      const minValue = Math.max(0, Math.min(...values) - .5), maxValue = Math.max(...values) + .5;
      const x = i => timestamps[0] === timestamps[timestamps.length-1] ? (x0+x1)/2 : x0 + (timestamps[i]-timestamps[0])/(timestamps[timestamps.length-1]-timestamps[0])*(x1-x0);
      const yy = v => base - (v-minValue)/(maxValue-minValue)*(base-top);
      for (let i=0;i<5;i++) {
        const value = minValue+(maxValue-minValue)*i/4;
        doc.setDrawColor(225,231,235); doc.setLineWidth(.2); doc.line(x0,yy(value),x1,yy(value));
        font(8); doc.text(value.toLocaleString('pt-BR',{maximumFractionDigits:1}), x0-3, yy(value)+1, {align:'right'});
      }
      font(8); doc.text('kg',margin,top-2);
      doc.setDrawColor(12,111,108); doc.setLineWidth(.8);
      for (let i=1;i<weights.length;i++) doc.line(x(i-1),yy(values[i-1]),x(i),yy(values[i]));
      doc.setFillColor(12,111,108); weights.forEach((w,i)=>doc.circle(x(i),yy(w.kg),1,'F'));
      font(8); doc.text(date(weights[0].date), x0,base+7); if(weights.length>1) doc.text(date(weights[weights.length-1].date),x1,base+7,{align:'right'});
      y = base + 18;
      function tableHead() {
        ensure(12); doc.setFillColor(233,244,242);doc.rect(margin,y-4,width,8,'F');font(9,true);
        doc.text('Data',18,y+1);doc.text('Peso (kg)',58,y+1);doc.text('Origem / aplicação vinculada',90,y+1);y+=12;
      }
      tableHead();
      for (const w of weights) {
        const linked=records.find(r=>r.id===w.sourceId);
        font(8); const origin=doc.splitTextToSize(clean(linked ? linked.product : w.sourceId==='profile' ? 'Cadastro do cão' : 'Pesagem avulsa'),100);
        const height=Math.max(8,origin.length*4+3);
        if(ensure(height))tableHead();
        font(8);doc.text(date(w.date),18,y);doc.text(Number(w.kg).toLocaleString('pt-BR'),58,y);doc.text(origin,90,y);
        y+=height;doc.setDrawColor(230,235,238);doc.setLineWidth(.2);doc.line(margin,y-4,195,y-4);
      }
    }
    const pages=doc.getNumberOfPages();
    for(let i=1;i<=pages;i++) {
      doc.setPage(i);doc.setDrawColor(220,228,231);doc.setLineWidth(.2);doc.line(margin,282,195,282);
      font(8,false,[100,112,122]);doc.text('PataLingo | Registro pessoal de saúde animal',margin,288);doc.text(`${i} / ${pages}`,195,288,{align:'right'});
    }
    return doc;
  }
  async function download(dog,user,options) {
    const safeName=String(dog.name||'animal').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9_-]+/g,'-').slice(0,60);
    const doc=build(dog,user,options);
    await doc.save(`cartao-vacinal-${safeName}-${H.today()}.pdf`, { returnPromise:true });
  }
  return { build, download };
});
