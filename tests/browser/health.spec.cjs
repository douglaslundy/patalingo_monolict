const { test, expect } = require('@playwright/test');
const H = require('../../public/health-core');

function cpf() {
  const digits = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
  for (let n = 9; n < 11; n++) {
    const sum = digits.reduce((s, d, i) => s + d * (n + 1 - i), 0);
    const v = (sum * 10) % 11;
    digits.push(v === 10 ? 0 : v);
  }
  return digits.join('');
}
async function account(request) {
  const data = { name: 'Tutor Teste', email: `test-${Date.now()}-${Math.random()}@example.test`, cpf: cpf(), password: '654321' };
  const response = await request.post('/api/v1/auth/register', { data });
  expect(response.status()).toBe(201);
  return { ...data, ...await response.json() };
}
async function login(page, user) {
  await page.goto('/');
  await page.locator('#loginEmail').fill(user.email);
  await page.locator('#loginPass').fill(user.password);
  await page.locator('#formLogin button[type="submit"]').click();
  await expect(page.locator('#studentShell')).toBeVisible();
}
async function dog(page, name = 'Mel') {
  await page.locator('[data-tab="meucao"]').click();
  await page.locator('#btnNewDog').click();
  await page.locator('#dogName').fill(name);
  await page.locator('#dogBreedInput').fill('Beagle');
  await page.locator('#dogDob').fill('2022-01-01');
  await page.locator('#dogWeight').fill('12');
  await page.locator('#formDogProfile button[type="submit"]').click();
  await expect(page.locator('#dogFormMsg')).toHaveText('Cão salvo na conta.');
}

test('profile, email/password and dark theme persist after F5 and a fresh browser context', async ({ page, request, browser }) => {
  const user = await account(request);
  await login(page, user);
  await page.locator('#btnNavMyProfile').click();
  await page.locator('#mpName').fill('Tutor Atualizado');
  const updatedCpf = cpf();
  await page.locator('#mpCpf').fill(updatedCpf);
  const email = 'updated-' + user.email;
  await page.locator('#mpEmail').fill(email);
  await page.locator('#mpPass').fill('765432');
  await page.locator('#myProfileBackdrop').click({ position: { x: 2, y: 2 } });
  await expect(page.locator('#myProfileBackdrop')).toBeVisible();
  await expect(page.locator('#mpName')).toHaveValue('Tutor Atualizado');
  await page.locator('#myProfileBackdrop .theme-switch').click();
  await page.locator('#formMyProfile button[type="submit"]').click();
  await expect(page.locator('#mpMsg')).toHaveText('Dados atualizados e salvos com sucesso!');
  await page.reload();
  await expect(page.locator('#studentShell')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.locator('#btnNavMyProfile').click();
  await expect(page.locator('#mpName')).toHaveValue('Tutor Atualizado');
  await expect(page.locator('#mpEmail')).toHaveValue(email);
  expect((await page.locator('#mpCpf').inputValue()).replace(/\D/g, '')).toBe(updatedCpf);
  const fresh = await browser.newContext();
  const freshPage = await fresh.newPage();
  await login(freshPage, { ...user, email, password: '765432' });
  await expect(freshPage.locator('html')).toHaveAttribute('data-theme', 'dark');
  await request.put('/api/v1/me', { headers:{Authorization:'Bearer '+user.token}, data:{theme:'light'} });
  await page.reload();
  await expect(page.locator('#studentShell')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await fresh.close();
});

test('applications of all four categories, due dates, edits and weights persist per dog and per account', async ({ page, request, browser }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const user = await account(request);
  await login(page, user);
  await dog(page);
  for (const [category, product, duration, unit] of [['antiparasitic','bravecto-oral',12,'weeks'], ['collar','seresto',8,'months'], ['vaccine','vanguard-v10',1,'years'], ['dewormer','drontal-plus',3,'months']]) {
    await page.locator('#healthNew').click();
    await page.locator('#healthCategory').selectOption(category);
    await page.locator('#healthProduct').selectOption(product);
    if (category === 'vaccine') {
      await page.locator('#healthStage').selectOption('primary');
      await expect(page.locator('#healthDuration')).toHaveValue('3');
      await expect(page.locator('#healthUnit')).toHaveValue('weeks');
      await page.locator('#healthStage').selectOption('booster');
    }
    await expect(page.locator('#healthDuration')).toHaveValue(String(duration));
    await page.locator('#healthApplied').fill('2026-01-31');
    await expect(page.locator('#healthNext')).toContainText(H.date(H.nextDate('2026-01-31',duration,unit)).toLocaleDateString('pt-BR',{timeZone:'UTC'}));
    await page.locator('#healthEntryWeight').fill('11.5');
    await page.locator('#healthEntryForm button[type="submit"]').click();
    await expect(page.locator('#healthStatus')).toHaveText('Aplicação e próxima data salvas na conta.');
  }
  await expect(page.locator('.health-record')).toHaveCount(4);
  await page.locator('#healthWeightDate').fill('2026-04-01');
  await page.locator('#healthWeightKg').fill('11.8');
  await page.locator('#healthWeightForm button[type="submit"]').click();
  await expect(page.locator('#healthStatus')).toHaveText('Pesagem salva na conta e gráfico atualizado.');
  await expect(page.locator('#healthChart polyline')).toHaveCount(1);
  await page.locator('[data-health-edit]').first().click();
  await page.locator('#healthNotes').fill('Revisado pelo veterinário <script>alert(1)</script>');
  await page.locator('#healthEntryForm button[type="submit"]').click();
  await expect(page.locator('#healthStatus')).toContainText('salvas na conta');
  await page.reload();
  await expect(page.locator('#studentShell')).toBeVisible();
  await page.locator('[data-tab="meucao"]').click();
  await expect(page.locator('.health-record')).toHaveCount(4);
  await expect(page.locator('#healthRecords')).toContainText('<script>alert(1)</script>');
  await expect(page.locator('#healthChart .weight-point')).toHaveCount(6);
  await dog(page, 'Thor');
  await expect(page.locator('.health-record')).toHaveCount(0);
  await page.locator('.dog-chip', { hasText:'Mel' }).click();
  await expect(page.locator('.health-record')).toHaveCount(4);
  await page.setViewportSize({ width:390, height:844 });
  await expect(page.locator('#dogHealthCard')).toBeVisible();
  const overflows = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  expect(overflows).toBe(false);
  await page.screenshot({ path: 'test-results/health-mobile.png', fullPage: true });
  page.once('dialog', dialog => dialog.accept());
  await page.locator('[data-health-delete]').first().click();
  await expect(page.locator('#healthStatus')).toHaveText('Aplicação excluída e alteração salva na conta.');
  await expect(page.locator('.health-record')).toHaveCount(3);
  await page.reload();
  await expect(page.locator('#studentShell')).toBeVisible();
  await page.locator('[data-tab="meucao"]').click();
  await expect(page.locator('.health-record')).toHaveCount(3);
  const other = await account(request);
  const fresh = await browser.newContext(); const freshPage = await fresh.newPage();
  await login(freshPage, other);
  await freshPage.locator('[data-tab="meucao"]').click();
  await expect(freshPage.locator('.health-record')).toHaveCount(0);
  await expect(freshPage.locator('#dogHealthCard')).not.toContainText('Mel');
  await fresh.close();
  expect(errors).toEqual([]);
});

test('API failures show an error and never confirm a profile save', async ({ page, request }) => {
  const user = await account(request); await login(page,user);
  await page.locator('#btnNavMyProfile').click();
  await page.route('**/api/v1/me', route => route.request().method() === 'PUT' ? route.fulfill({ status:503, contentType:'application/json', body:JSON.stringify({message:'Banco indisponível'}) }) : route.continue());
  await page.locator('#mpName').fill('Não deve persistir');
  await page.locator('#formMyProfile button[type="submit"]').click();
  await expect(page.locator('#mpMsg')).toContainText('Não foi possível salvar');
  await page.unroute('**/api/v1/me'); await page.reload();
  await expect(page.locator('#studentShell')).toBeVisible();
  await page.locator('#btnNavMyProfile').click();
  await expect(page.locator('#mpName')).toHaveValue(user.name);
});

test('pending health changes survive F5, retry successfully and appear in a fresh browser', async ({ page, request, browser }) => {
  const user = await account(request); await login(page,user); await dog(page);
  await page.route('**/api/v1/me/progress', route => route.request().method() === 'PUT' ? route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({message:'Sem conexão de teste'})}) : route.continue());
  await page.locator('#healthWeightDate').fill('2026-03-01');
  await page.locator('#healthWeightKg').fill('10.2');
  await page.locator('#healthWeightForm button[type="submit"]').click();
  await expect(page.locator('#healthStatus')).toContainText('Salvo apenas neste dispositivo');
  await page.reload();
  await expect(page.locator('#studentShell')).toBeVisible();
  await page.locator('[data-tab="meucao"]').click();
  await expect(page.locator('#healthChart .weight-point')).toHaveCount(2);
  await expect(page.locator('#healthRetry')).toBeVisible();
  await page.unroute('**/api/v1/me/progress');
  await page.locator('#healthRetry').click();
  await expect(page.locator('#healthStatus')).toHaveText('Dados sincronizados com a conta.');
  const fresh = await browser.newContext(); const freshPage = await fresh.newPage();
  await login(freshPage,user); await freshPage.locator('[data-tab="meucao"]').click();
  await expect(freshPage.locator('#healthChart .weight-point')).toHaveCount(2);
  await freshPage.locator('.health-table-wrap summary').click();
  const row = freshPage.locator('#healthWeightRows tr').filter({hasText:'10,2 kg'});
  await row.locator('[data-weight-edit]').click();
  await freshPage.locator('#healthWeightKg').fill('10.5');
  await freshPage.locator('#healthWeightForm button[type="submit"]').click();
  await expect(freshPage.locator('#healthStatus')).toContainText('Pesagem salva na conta');
  await freshPage.locator('.health-table-wrap summary').click();
  freshPage.once('dialog',dialog=>dialog.accept());
  await freshPage.locator('#healthWeightRows tr').filter({hasText:'10,5 kg'}).locator('[data-weight-delete]').click();
  await expect(freshPage.locator('#healthChart .weight-point')).toHaveCount(1);
  await fresh.close();
});

test('health API rejects forged dates and keeps each account isolated under parallel writes', async ({ request }) => {
  const a=await account(request), b=await account(request);
  const headers = u => ({Authorization:'Bearer '+u.token});
  const responses=await Promise.all([
    request.put('/api/v1/me', {headers:headers(a),data:{name:'Conta A atualizada'}}),
    request.put('/api/v1/me', {headers:headers(b),data:{name:'Conta B atualizada'}}),
  ]);
  responses.forEach(r=>expect(r.status()).toBe(200));
  expect((await (await request.get('/api/v1/me',{headers:headers(a)})).json()).user.name).toBe('Conta A atualizada');
  expect((await (await request.get('/api/v1/me',{headers:headers(b)})).json()).user.name).toBe('Conta B atualizada');
  const bad=await request.put('/api/v1/me/progress',{headers:headers(a),data:{dogs:[{id:'d',name:'Mel',weight:10,healthRecords:[{id:'r',category:'vaccine',product:'V10',appliedOn:'2026-02-30',duration:1,unit:'years'}]}]}});
  expect(bad.status()).toBe(422);
});

test('custom products persist across dogs and browsers, auto-fill timing, and export all records to PDF', async ({ page, request, browser }) => {
  const user = await account(request); await login(page,user); await dog(page,'Mel PDF');
  await page.locator('#healthNew').click();
  await page.locator('#healthCategory').selectOption('collar');
  await page.locator('#healthProduct').selectOption('seresto');
  await expect(page.locator('#healthDuration')).toHaveValue('8');
  await expect(page.locator('#healthUnit')).toHaveValue('months');
  await page.locator('#healthApplied').fill('2026-01-31');
  await page.locator('#healthNotes').fill('Observação com acentuação. Não descartar este texto.');
  await page.locator('#healthAddProduct').click();
  await page.locator('#healthNewBrand').fill('Marca Especial');
  await page.locator('#healthNewName').fill('Coleira personalizada');
  await page.locator('#healthNewDuration').fill('7');
  await page.locator('#healthNewUnit').selectOption('weeks');
  await page.locator('#healthProductForm button[type="submit"]').click();
  await expect(page.locator('#healthStatus')).toContainText('Produto salvo na conta');
  const productId = await page.locator('#healthProduct').inputValue();
  expect(productId).toMatch(/^custom_/);
  await expect(page.locator('#healthDuration')).toHaveValue('7');
  await expect(page.locator('#healthUnit')).toHaveValue('weeks');
  await expect(page.locator('#healthNext')).toContainText('21/03/2026');
  await expect(page.locator('#healthApplied')).toHaveValue('2026-01-31');
  await expect(page.locator('#healthNotes')).toHaveValue(/Não descartar/);
  await page.locator('#healthBatch').fill('LOTE-PDF-123');
  await page.locator('#healthVet').fill('Dra. Ana - CRMV 12345');
  await page.locator('#healthEntryForm button[type="submit"]').click();
  await expect(page.locator('#healthStatus')).toContainText('salvas na conta');
  await page.locator('[data-health-filter="vaccine"]').click();
  await expect(page.locator('.health-record')).toHaveCount(0);
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#healthPdf').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^cartao-vacinal-Mel-PDF-.*\.pdf$/);
  await download.saveAs('test-results/cartao-vacinal-browser.pdf');
  await expect(page.locator('#healthStatus')).toContainText('PDF gerado');
  await dog(page,'Thor produtos');
  await page.locator('#healthNew').click();
  await page.locator('#healthCategory').selectOption('collar');
  await page.locator('#healthProduct').selectOption(productId);
  await expect(page.locator('#healthDuration')).toHaveValue('7');
  await page.reload(); await expect(page.locator('#studentShell')).toBeVisible();
  await page.locator('[data-tab="meucao"]').click(); await page.locator('#healthNew').click();
  await page.locator('#healthCategory').selectOption('collar');
  await page.locator('#healthProduct').selectOption(productId);
  await expect(page.locator('#healthDuration')).toHaveValue('7');
  const fresh = await browser.newContext(); const freshPage = await fresh.newPage();
  await login(freshPage,user); await freshPage.locator('[data-tab="meucao"]').click(); await freshPage.locator('#healthNew').click();
  await freshPage.locator('#healthCategory').selectOption('collar');
  await freshPage.locator('#healthProduct').selectOption(productId);
  await expect(freshPage.locator('#healthDuration')).toHaveValue('7');
  await fresh.close();
  const other=await account(request);
  const response=await request.get('/api/v1/me',{headers:{Authorization:'Bearer '+other.token}});
  expect((await response.json()).user.progress.healthProducts || []).toEqual([]);
});
