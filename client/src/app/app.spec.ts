import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { App } from './app';
import { AuthService } from './auth/auth.service';

const contaProfissional = {
  id: 'u1',
  nomeCompleto: 'Dono Teste',
  email: 'dono@exemplo.com',
  telefone: '11999999999',
  tipo: 'Professional',
  vinculos: [
    {
      id: 'v1',
      barbeariaId: 'b1',
      profissionalId: 'p1',
      cargo: 'Proprietario',
      situacao: 'Ativo',
    },
  ],
};

const barbearia = {
  id: 'b1',
  nome: 'Barbearia Teste',
  telefoneComercial: '1133334444',
  emailComercial: 'contato@exemplo.com',
  cidade: 'São Paulo',
  endereco: 'Rua Teste, 1',
  instagram: null,
  codigoConvite: 'ABC23456',
  fusoHorarioId: 'America/Sao_Paulo',
};

const resumoDashboard = {
  hoje: 0,
  estaSemana: 0,
  cancelamentos: 0,
  recebidoNoMes: 0,
  proximos: [],
};

const contaCliente = {
  id: 'u2',
  nomeCompleto: 'Cliente Teste',
  email: 'cliente@exemplo.com',
  telefone: '11988887777',
  tipo: 'Customer',
  vinculos: [],
};

describe('App', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    try {
      http.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  function responderDashboard(): void {
    http.expectOne('/api/v1/barbearias/b1').flush(barbearia);
    http.expectOne('/api/v1/barbearias/b1/dashboard').flush(resumoDashboard);
  }

  it('opens the dashboard after a successful professional login', () => {
    const fixture = TestBed.createComponent(App);
    http.expectOne('/api/v1/auth/me').flush(null, { status: 401, statusText: 'Unauthorized' });
    TestBed.flushEffects();

    TestBed.inject(AuthService).entrar({
      email: 'dono@exemplo.com',
      senha: 'Senha123',
    });
    http.expectOne('/api/v1/auth/login').flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne('/api/v1/auth/me').flush(contaProfissional);
    TestBed.flushEffects();
    responderDashboard();

    expect(fixture.componentInstance.tela()).toBe('dashboard');
    fixture.destroy();
  });

  it('opens the dashboard when a professional session is restored', () => {
    const fixture = TestBed.createComponent(App);
    http.expectOne('/api/v1/auth/me').flush(contaProfissional);
    TestBed.flushEffects();
    responderDashboard();

    expect(fixture.componentInstance.tela()).toBe('dashboard');
    fixture.destroy();
  });

  it('opens Agendar when a customer session is restored', () => {
    const fixture = TestBed.createComponent(App);
    http.expectOne('/api/v1/auth/me').flush(contaCliente);
    TestBed.flushEffects();

    expect(fixture.componentInstance.tela()).toBe('agendar');
    http.expectOne('/api/v1/barbearias/disponiveis').flush([]);
    fixture.destroy();
  });

  it('opens Agendar after a successful customer login', () => {
    const fixture = TestBed.createComponent(App);
    http.expectOne('/api/v1/auth/me').flush(null, { status: 401, statusText: 'Unauthorized' });
    TestBed.flushEffects();

    TestBed.inject(AuthService).entrar({
      email: 'cliente@exemplo.com',
      senha: 'Senha123',
    });
    http.expectOne('/api/v1/auth/login').flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne('/api/v1/auth/me').flush(contaCliente);
    TestBed.flushEffects();

    expect(fixture.componentInstance.tela()).toBe('agendar');
    http.expectOne('/api/v1/barbearias/disponiveis').flush([]);
    fixture.destroy();
  });

  it('keeps the restored landing screen after a page reload simulation', () => {
    const fixture = TestBed.createComponent(App);
    http.expectOne('/api/v1/auth/me').flush(contaCliente);
    TestBed.flushEffects();

    expect(fixture.componentInstance.tela()).toBe('agendar');
    http.expectOne('/api/v1/barbearias/disponiveis').flush([]);
    fixture.destroy();

    const recarregado = TestBed.createComponent(App);
    http.expectOne('/api/v1/auth/me').flush(contaProfissional);
    TestBed.flushEffects();
    responderDashboard();

    expect(recarregado.componentInstance.tela()).toBe('dashboard');
    recarregado.destroy();
  });

  it('does not overwrite manual navigation after authentication', () => {
    const fixture = TestBed.createComponent(App);
    http.expectOne('/api/v1/auth/me').flush(contaProfissional);
    TestBed.flushEffects();
    responderDashboard();

    fixture.componentInstance.abrirServicos();
    expect(fixture.componentInstance.tela()).toBe('servicos');

    TestBed.flushEffects();
    fixture.detectChanges();
    http.expectOne('/api/v1/barbearias/b1/servicos').flush([]);

    expect(fixture.componentInstance.tela()).toBe('servicos');
    fixture.destroy();
  });

  it('routes to the correct screen after logout and login with another profile', () => {
    const fixture = TestBed.createComponent(App);
    http.expectOne('/api/v1/auth/me').flush(contaProfissional);
    TestBed.flushEffects();
    responderDashboard();
    expect(fixture.componentInstance.tela()).toBe('dashboard');

    fixture.componentInstance.sair();
    http.expectOne('/api/v1/auth/logout').flush(null, { status: 204, statusText: 'No Content' });
    TestBed.flushEffects();
    expect(fixture.componentInstance.tela()).toBe('escolha');

    TestBed.inject(AuthService).entrar({
      email: 'cliente@exemplo.com',
      senha: 'Senha123',
    });
    http.expectOne('/api/v1/auth/login').flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne('/api/v1/auth/me').flush(contaCliente);
    TestBed.flushEffects();

    expect(fixture.componentInstance.tela()).toBe('agendar');
    http.expectOne('/api/v1/barbearias/disponiveis').flush([]);
    fixture.destroy();
  });

  const navegacoes: Array<[keyof App, string]> = [
    ['abrirConta', 'conta'],
    ['abrirCriarBarbearia', 'criar-barbearia'],
    ['abrirEntrarBarbearia', 'entrar-barbearia'],
    ['abrirProfissionais', 'profissionais'],
    ['abrirServicos', 'servicos'],
    ['abrirAgenda', 'agenda'],
    ['abrirAgendar', 'agendar'],
    ['abrirNotificacoes', 'notificacoes'],
    ['abrirDashboard', 'dashboard'],
    ['abrirClientes', 'clientes'],
    ['abrirMeus', 'meus'],
    ['abrirHorarios', 'horarios'],
    ['abrirDisponibilidade', 'disponibilidade'],
    ['abrirBloqueios', 'bloqueios'],
    ['abrirEscolha', 'escolha'],
    ['abrirLogin', 'login'],
    ['abrirCadastro', 'cadastro'],
  ];

  it.each(navegacoes)('%s opens %s', (metodo, esperado) => {
    const fixture = TestBed.createComponent(App);
    http.expectOne('/api/v1/auth/me').flush(null, { status: 401, statusText: 'Unauthorized' });
    TestBed.flushEffects();

    const componente = fixture.componentInstance as any;
    componente[metodo]();

    expect(componente.tela()).toBe(esperado);
    fixture.destroy();
  });

  it('selects a profile before opening cadastro', () => {
    const fixture = TestBed.createComponent(App);
    http.expectOne('/api/v1/auth/me').flush(null, { status: 401, statusText: 'Unauthorized' });
    TestBed.flushEffects();

    fixture.componentInstance.escolherPerfil('profissional');

    expect(fixture.componentInstance.tela()).toBe('cadastro');
    expect(fixture.componentInstance.perfil()).toBe('profissional');
    fixture.destroy();
  });

  it('opens login as a professional', () => {
    const fixture = TestBed.createComponent(App);
    http.expectOne('/api/v1/auth/me').flush(null, { status: 401, statusText: 'Unauthorized' });
    TestBed.flushEffects();

    fixture.componentInstance.entrarComoProfissional();

    expect(fixture.componentInstance.tela()).toBe('login');
    expect(fixture.componentInstance.perfil()).toBe('profissional');
    fixture.destroy();
  });

  it('restores the selected vinculo without changing the screen', () => {
    const fixture = TestBed.createComponent(App);
    http.expectOne('/api/v1/auth/me').flush(null, { status: 401, statusText: 'Unauthorized' });
    TestBed.flushEffects();

    fixture.componentInstance.selecionarVinculo({
      id: 'v1',
      barbeariaId: 'b1',
      profissionalId: 'p1',
      cargo: 'Proprietario',
      situacao: 'Ativo',
    });

    expect(fixture.componentInstance.barbeariaId()).toBe('b1');
    expect(fixture.componentInstance.tela()).toBe('escolha');
    fixture.destroy();
  });

  it('opens and returns from appointment details', () => {
    const fixture = TestBed.createComponent(App);
    http.expectOne('/api/v1/auth/me').flush(null, { status: 401, statusText: 'Unauthorized' });
    TestBed.flushEffects();

    fixture.componentInstance.abrirDetalheDaAgenda();
    expect(fixture.componentInstance.tela()).toBe('detalhe');
    fixture.componentInstance.voltarDeDetalhe();
    expect(fixture.componentInstance.tela()).toBe('agenda');

    fixture.componentInstance.abrirDetalheDosMeus();
    expect(fixture.componentInstance.tela()).toBe('detalhe');
    fixture.componentInstance.voltarDeDetalhe();
    expect(fixture.componentInstance.tela()).toBe('meus');
    fixture.destroy();
  });

  it('toggles and closes the menu', () => {
    const fixture = TestBed.createComponent(App);
    http.expectOne('/api/v1/auth/me').flush(null, { status: 401, statusText: 'Unauthorized' });
    TestBed.flushEffects();

    fixture.componentInstance.alternarMenu();
    expect(fixture.componentInstance.menuAberto()).toBe(true);
    fixture.componentInstance.alternarMenu();
    expect(fixture.componentInstance.menuAberto()).toBe(false);
    fixture.componentInstance.alternarMenu();
    fixture.componentInstance.fecharMenu();
    expect(fixture.componentInstance.menuAberto()).toBe(false);
    fixture.destroy();
  });

  it('returns to the initial screen after logout', () => {
    const fixture = TestBed.createComponent(App);
    http.expectOne('/api/v1/auth/me').flush(null, { status: 401, statusText: 'Unauthorized' });
    TestBed.flushEffects();

    fixture.componentInstance.sair();
    http.expectOne('/api/v1/auth/logout').flush(null, { status: 204, statusText: 'No Content' });
    TestBed.flushEffects();

    expect(fixture.componentInstance.tela()).toBe('escolha');
    fixture.destroy();
  });
});
