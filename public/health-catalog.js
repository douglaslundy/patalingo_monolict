// Resumos das fontes dos fabricantes consultadas em 30/12/2026.
// Intervalos de reaplicação não são prazo de validade da embalagem nem prescrição.
window.PataHealthCatalog = [
  { id: 'bravecto-oral', category: 'antiparasitic', name: 'Bravecto — comprimido mastigável', duration: 12, unit: 'weeks', note: 'Pulgas e carrapatos: 12 semanas. Outras apresentações podem ter intervalos diferentes.', source: 'https://www.msd-saude-animal.com.br/produto/bravecto/' },
  { id: 'bravecto-365', category: 'antiparasitic', name: 'Bravecto 365 — injetável', duration: 1, unit: 'years', note: 'Apresentação anual, aplicada pelo médico-veterinário. Não confundir com o comprimido de 12 semanas.', source: 'https://br.bravecto.com/caes/' },
  { id: 'simparic', category: 'antiparasitic', name: 'Simparic — sarolaner', duration: 1, unit: 'months', note: 'Tratamento mensal. O fabricante informa efeito de até 35 dias; o lembrete usa o intervalo mensal de tratamento.', source: 'https://www.zoetis.com.br/especies/animais-de-companhia/dezenvolve/pdf/folheto-tecnico-simparic-2022-digital.pdf' },
  { id: 'nexgard', category: 'antiparasitic', name: 'NexGard — afoxolaner', duration: 1, unit: 'months', note: 'Administração mensal para pulgas e carrapatos. Selecione a apresentação prescrita para o peso do cão.', source: 'https://nexgardbrasil.com.br/cachorro/produtos/nexgard' },
  { id: 'nexgard-spectra', category: 'antiparasitic', name: 'NexGard Spectra', duration: 1, unit: 'months', note: 'Intervalo mensal. O tratamento de vermes e outros parasitas pode exigir avaliação e protocolo específicos.', source: 'https://nexgardbrasil.com.br/cachorro/produtos/nexgard-spectra' },
  { id: 'credeli', category: 'antiparasitic', name: 'Credeli — lotilaner', duration: 1, unit: 'months', note: 'Uma administração por mês para pulgas e carrapatos, conforme bula e orientação veterinária.', source: 'https://meupet.elanco.com/br/nossos-produtos/credeli' },
  { id: 'seresto', category: 'collar', name: 'Seresto', duration: 8, unit: 'months', note: 'Até 8 meses contra pulgas e carrapatos em cães. Condições de uso e banhos podem interferir na proteção; confira a bula.', source: 'https://meupet.elanco.com/br/nossos-produtos/seresto/seresto-caes' },
  { id: 'scalibor', category: 'collar', name: 'Scalibor', duration: 4, unit: 'months', note: 'Até 4 meses para mosquitos e moscas, conforme a bula brasileira consultada. Não extrapolar essa duração para todos os parasitas.', source: 'https://www.msd-saude-animal.com.br/produto/scalibor/' },
  { id: 'leevre', category: 'collar', name: 'Leevre', duration: 6, unit: 'months', note: 'Referência: 6 meses para carrapatos e vetor da leishmaniose; até 9 meses para pulgas. O lembrete usa o menor intervalo, 6 meses. Ajustar conforme a bula da apresentação.', source: 'https://ourofino.com/wp-content/uploads/2025/01/LEEVRE_FICHA-TECNICA.pdf' },
  { id: 'vanguard-v10', category: 'vaccine', name: 'V10 — Vanguard Plus', duration: 1, unit: 'years', note: 'Reforço anual após o esquema inicial. A bula descreve vacinação primária com 3 doses, separadas por 3 semanas; o veterinário pode adaptar o protocolo.', source: 'https://www2.zoetis.com.br/content/pt/pages/Especies/Caes-e-Gatos/Veterinario/Bulario/_assets/Vanguard-Plus.pdf' },
  { id: 'vanguard-v8', category: 'vaccine', name: 'V8 — Vanguard HTLP 5/CV-L', duration: 1, unit: 'years', note: 'Referência de reforço anual no programa do fabricante. Esquema inicial e risco individual devem ser definidos pelo veterinário.', source: 'https://www.zoetis.com.br/_locale-assets/arquivos/animais-de-companhia/biblioteca/materiais-tecnicos-de-produtos/estudo-eficacia-vanguard-2019.pdf' },
  { id: 'nobivac-raiva', category: 'vaccine', name: 'Antirrábica — Nobivac Raiva', duration: 1, unit: 'years', note: 'Revacinação anual na bula brasileira; programa ajustável pelo veterinário conforme a legislação. Não confundir com prazo de validade do frasco.', source: 'https://www.msd-saude-animal.com.br/produto/nobivac-raiva/' },
  { id: 'bronchiguard', category: 'vaccine', name: 'Tosse dos canis — BronchiGuard', duration: 1, unit: 'years', note: 'Referência de reforço anual. O esquema inicial da vacina injetável tem doses adicionais; confirme o intervalo prescrito.', source: 'https://www.zoetis.com.br/_locale-assets/arquivos/animais-de-companhia/biblioteca/materiais-tecnicos-de-produtos/estudo-eficacia-vanguard-2019.pdf' },
  { id: 'drontal-plus', category: 'dewormer', name: 'Drontal Plus + Sabor', duration: 3, unit: 'months', note: 'O fabricante cita repetição a cada 3 meses ou conforme orientação veterinária. Isso é intervalo de controle, não proteção contínua. Filhotes e giárdia exigem protocolos diferentes.', source: 'https://meupet.elanco.com/br/nossos-produtos/drontal/drontal-caes-plus' },
];

// Esquemas iniciais descritos nos programas/bulas das vacinas específicas.
for (const product of window.PataHealthCatalog) {
  if (['vanguard-v10', 'vanguard-v8', 'bronchiguard'].includes(product.id)) {
    product.primaryDuration = 3;
    product.primaryUnit = 'weeks';
  }
}
