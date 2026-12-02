import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('escolha de perfil exibe as opções de cliente e profissional', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('button', { name: 'Sou cliente' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sou profissional' })).toBeVisible();
});

test('cadastro de cliente não solicita senha', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Sou cliente' }).click();

  await expect(page.getByRole('heading', { name: 'Criar conta' })).toBeVisible();
  await expect(page.locator('input#senha')).toHaveCount(0);
  await expect(page.locator('input#confirmarSenha')).toHaveCount(0);

  await page.locator('input#nome').fill('Cliente E2E');
  await page.locator('input#email').fill('cliente-e2e@exemplo.com');
  await page.locator('input#telefone').fill('11999999999');

  await page.getByRole('button', { name: 'Cadastrar' }).click();
  await expect(
    page.getByRole('region', { name: 'Criar conta' }).getByRole('alert'),
  ).toBeVisible();
});

test('login de cliente solicita código por e-mail', async ({ page }) => {
  await page.route('**/api/v1/auth/otp/solicitar', (rota) =>
    rota.fulfill({
      status: 400,
      contentType: 'application/problem+json',
      body: JSON.stringify({ code: 'validation.failed', detail: 'Revise os campos informados.' }),
    }),
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar como cliente' }).click();

  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();
  await expect(page.locator('input#login-senha')).toHaveCount(0);

  await page.locator('input#login-email').fill('usuario@exemplo.com');
  await page.getByRole('button', { name: 'Enviar código' }).click();

  await expect(page.locator('.alert')).toBeVisible();
});

test('verificação OTP aceita código colado e reenvia solicitação', async ({ page }) => {
  await page.route('**/api/v1/auth/me', (rota) =>
    rota.fulfill({
      status: 401,
      contentType: 'application/json',
      body: JSON.stringify({ detail: 'Não autenticado.' }),
    }),
  );
  await page.route('**/api/v1/auth/otp/solicitar', (rota) =>
    rota.fulfill({ status: 202, contentType: 'application/json', body: '{}' }),
  );

  let codigoVerificado: string | null = null;
  await page.route('**/api/v1/auth/otp/verificar', (rota) => {
    codigoVerificado = (rota.request().postDataJSON() as { codigo: string }).codigo;
    return rota.fulfill({ status: 204 });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar como cliente' }).click();
  await page.locator('input#login-email').fill('cliente-otp@exemplo.com');
  await page.getByRole('button', { name: 'Enviar código' }).click();

  await expect(page.getByRole('heading', { name: 'Confirmar código' })).toBeVisible();
  await expect(page.getByText('cliente-otp@exemplo.com')).toBeVisible();

  const campos = page.locator('input.pb-otp-digito');
  await expect(campos).toHaveCount(6);

  const caixa = await campos.first().boundingBox();
  expect(caixa?.height).toBeGreaterThanOrEqual(44);
  expect(caixa?.width).toBeGreaterThanOrEqual(44);

  await campos.first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(campos.nth(1)).toBeFocused();

  await campos.first().evaluate((elemento) => {
    const evento = new Event('paste', { bubbles: true, cancelable: true }) as Event & {
      clipboardData: { getData: (tipo: string) => string };
    };
    Object.defineProperty(evento, 'clipboardData', { value: { getData: () => '123456' } });
    elemento.dispatchEvent(evento);
  });
  await expect(campos.nth(5)).toHaveValue('6');
  await expect(page.getByRole('button', { name: 'Confirmar' })).toBeEnabled();

  await page.getByRole('button', { name: 'Reenviar código' }).click();
  await expect(page.locator('.pb-otp-feedback')).toContainText('Se a conta existir');
  await expect(campos.first()).toHaveValue('');

  await campos.first().evaluate((elemento) => {
    const evento = new Event('paste', { bubbles: true, cancelable: true }) as Event & {
      clipboardData: { getData: (tipo: string) => string };
    };
    Object.defineProperty(evento, 'clipboardData', { value: { getData: () => '123456' } });
    elemento.dispatchEvent(evento);
  });
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await expect.poll(() => codigoVerificado).toBe('123456');
});

test('verificação OTP mantém seis campos utilizáveis em viewport móvel', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/v1/auth/me', (rota) =>
    rota.fulfill({ status: 401, contentType: 'application/json', body: '{}' }),
  );
  await page.route('**/api/v1/auth/otp/solicitar', (rota) =>
    rota.fulfill({ status: 202, contentType: 'application/json', body: '{}' }),
  );

  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar como cliente' }).click();
  await page.locator('input#login-email').fill('cliente@exemplo.com');
  await page.getByRole('button', { name: 'Enviar código' }).click();

  const campos = page.locator('input.pb-otp-digito');
  await expect(campos).toHaveCount(6);
  for (const campo of await campos.all()) {
    const caixa = await campo.boundingBox();
    expect(caixa?.height).toBeGreaterThanOrEqual(44);
    expect(caixa?.width).toBeGreaterThanOrEqual(44);
  }
  await expect(page.getByRole('button', { name: 'Confirmar' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reenviar código' })).toBeVisible();
});

test('logout bem-sucedido retorna à tela pública sem tela em branco', async ({ page }) => {
  await page.route('**/api/v1/auth/me', (rota) =>
    rota.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: '1',
        nomeCompleto: 'Cliente',
        email: 'cliente@exemplo.com',
        telefone: null,
        tipo: 'Customer',
      }),
    }),
  );
  await page.route('**/api/v1/notificacoes', (rota) =>
    rota.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ itens: [], naoLidas: 0, pagina: 1, tamanho: 20 }),
    }),
  );
  await page.route('**/api/v1/auth/logout', (rota) => rota.fulfill({ status: 204 }));

  await page.goto('/');
  const sair = page
    .getByRole('navigation', { name: 'Navegação principal' })
    .getByRole('button', { name: 'Sair' });
  await expect(sair).toBeVisible();
  await sair.click();

  await expect(page.getByRole('heading', { name: 'Bem-vindo ao PontoBarber' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sou cliente' })).toBeVisible();
});

test('logout com falha limpa a sessão e informa o usuário', async ({ page }) => {
  await page.route('**/api/v1/auth/me', (rota) =>
    rota.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: '1',
        nomeCompleto: 'Cliente',
        email: 'cliente@exemplo.com',
        telefone: null,
        tipo: 'Customer',
      }),
    }),
  );
  await page.route('**/api/v1/notificacoes', (rota) =>
    rota.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ itens: [], naoLidas: 0, pagina: 1, tamanho: 20 }),
    }),
  );
  await page.route('**/api/v1/auth/logout', (rota) =>
    rota.fulfill({
      status: 500,
      contentType: 'application/problem+json',
      body: JSON.stringify({ code: 'internal.error', detail: 'Falha fictícia.' }),
    }),
  );

  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Navegação principal' })
    .getByRole('button', { name: 'Sair' })
    .click();

  await expect(page.getByRole('alert')).toContainText('Sessão encerrada neste dispositivo');
  await expect(page.getByRole('heading', { name: 'Bem-vindo ao PontoBarber' })).toBeVisible();
});

test('login profissional mantém e-mail e senha', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Entrar como profissional' }).click();

  await expect(page.locator('input#login-senha')).toBeVisible();
  await page.locator('input#login-email').fill('usuario@exemplo.com');
  await page.locator('input#login-senha').fill('Senha123');
  await page.getByRole('button', { name: 'Entrar', exact: true }).last().click();

  await expect(page.locator('.alert')).toBeVisible();
});

test('múltiplos vínculos ativos exigem seleção explícita da barbearia', async ({ page }) => {
  await page.route('**/api/v1/auth/me', (rota) =>
    rota.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 'u1',
        nomeCompleto: 'Profissional',
        email: 'prof@exemplo.com',
        telefone: null,
        tipo: 'Professional',
        vinculos: [
          {
            id: 'v1',
            barbeariaId: 'b1',
            profissionalId: 'p1',
            cargo: 'Proprietario',
            situacao: 'Ativo',
          },
          {
            id: 'v2',
            barbeariaId: 'b2',
            profissionalId: 'p2',
            cargo: 'Barbeiro',
            situacao: 'Ativo',
          },
        ],
      }),
    }),
  );

  await page.goto('/');
  await expect(page.getByText('Você possui mais de uma barbearia ativa.')).toBeVisible();

  await page.getByRole('button', { name: 'Barbearia b2' }).click();

  await expect(page.getByText('Você possui mais de uma barbearia ativa.')).toBeHidden();
});

test('um único vínculo ativo é restaurado após recarregar a página', async ({ page }) => {
  await page.route('**/api/v1/auth/me', (rota) =>
    rota.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 'u1',
        nomeCompleto: 'Profissional',
        email: 'prof@exemplo.com',
        telefone: null,
        tipo: 'Professional',
        vinculos: [
          {
            id: 'v1',
            barbeariaId: 'b1',
            profissionalId: 'p1',
            cargo: 'Barbeiro',
            situacao: 'Ativo',
          },
        ],
      }),
    }),
  );

  await page.goto('/');
  await expect(page.getByText('Você possui mais de uma barbearia ativa.')).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toBeVisible();

  await page.reload();

  await expect(page.getByText('Você possui mais de uma barbearia ativa.')).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toBeVisible();
});

test('página inicial não apresenta violações críticas de acessibilidade', async ({ page }) => {
  await page.goto('/');

  const resultados = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();

  const criticas = resultados.violations.filter((violacao) => violacao.impact === 'critical');
  expect(criticas, criticas.map((violacao) => violacao.help).join('; ')).toEqual([]);
});
