import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection, signal, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../auth/auth.service';
import { BarbeariaService } from '../barbearia/barbearia.service';
import { violacoesCriticas } from '../../testing/axe';
import { Bloqueios } from './bloqueios/bloqueios';
import { Disponibilidade } from './disponibilidade/disponibilidade';
import { Horarios } from './horarios/horarios';
import { ConfiguracoesService } from './configuracoes.service';

const semana = [
  { diaSemana: 1, abreAs: '09:00:00', fechaAs: '18:00:00', fechado: false },
  { diaSemana: 2, abreAs: '09:00:00', fechaAs: '18:00:00', fechado: false },
  { diaSemana: 3, abreAs: '09:00:00', fechaAs: '18:00:00', fechado: false },
  { diaSemana: 4, abreAs: '09:00:00', fechaAs: '18:00:00', fechado: false },
  { diaSemana: 5, abreAs: '09:00:00', fechaAs: '18:00:00', fechado: false },
  { diaSemana: 6, abreAs: '09:00:00', fechaAs: '18:00:00', fechado: false },
  { diaSemana: 7, abreAs: null, fechaAs: null, fechado: true },
];

describe('ConfiguracoesService', () => {
  let servico: ConfiguracoesService;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    servico = TestBed.inject(ConfiguracoesService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('should read and save weekly opening hours', () => {
    servico.listarHorarios('b1');
    http.expectOne('/api/v1/barbearias/b1/horarios-funcionamento').flush(semana);
    expect(servico.horarios()).toEqual(semana);

    servico.salvarHorarios('b1', semana);
    const req = http.expectOne('/api/v1/barbearias/b1/horarios-funcionamento');
    expect(req.request.method).toBe('PUT');
    req.flush(semana);
    expect(servico.sucesso()).toContain('Horários');
  });

  it('should read and save weekly availability', () => {
    const janela = { id: 'j1', diaSemana: 1, iniciaEm: '10:00:00', terminaEm: '12:00:00' };
    servico.listarDisponibilidade('b1', 'p1').subscribe();
    http.expectOne('/api/v1/barbearias/b1/profissionais/p1/disponibilidade').flush([janela]);

    servico.salvarDisponibilidade('b1', 'p1', [janela]).subscribe();
    const req = http.expectOne('/api/v1/barbearias/b1/profissionais/p1/disponibilidade');
    expect(req.request.method).toBe('PUT');
    req.flush([janela]);
    expect(servico.disponibilidade()).toEqual([janela]);
  });

  it('should create and remove blocks', () => {
    servico.criarBloqueio('b1', 'p1', {
      iniciaEmUtc: '2026-11-30T13:00:00Z',
      terminaEmUtc: '2026-11-30T14:00:00Z',
      motivo: 'Almoço',
    });
    const criacao = http.expectOne('/api/v1/barbearias/b1/profissionais/p1/blocks');
    expect(criacao.request.method).toBe('POST');
    criacao.flush(null);
    http.expectOne('/api/v1/barbearias/b1/profissionais/p1/blocks').flush([]);

    servico.removerBloqueio('b1', 'p1', 'bl1');
    const remocao = http.expectOne('/api/v1/barbearias/b1/profissionais/p1/blocks/bl1');
    expect(remocao.request.method).toBe('DELETE');
    remocao.flush(null);
    http.expectOne('/api/v1/barbearias/b1/profissionais/p1/blocks').flush([]);
  });
});

describe('Telas de configuração', () => {
  async function configurar() {
    await TestBed.configureTestingModule({
      imports: [Horarios, Disponibilidade, Bloqueios],
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: AuthService,
          useValue: { conta: signal({ tipo: 'Professional' }), erro: signal(null) },
        },
        {
          provide: BarbeariaService,
          useValue: {
            barbeariaId: signal('b1'),
            barbearia: signal({ codigoConvite: 'ABC23456', fusoHorarioId: 'America/Sao_Paulo' }),
            vinculo: signal({ profissionalId: 'p1', cargo: 'Proprietario' }),
            profissionais: signal([
              { id: 'p1', nomeCompleto: 'Dono', telefone: null, situacao: 'Ativo' },
            ]),
            obter: vi.fn(),
            listarProfissionais: vi.fn(),
            carregando: signal(false),
            erro: signal(null),
          },
        },
        {
          provide: ConfiguracoesService,
          useValue: {
            horarios: signal(semana),
            disponibilidade: signal([
              { id: 'j1', diaSemana: 1, iniciaEm: '10:00:00', terminaEm: '12:00:00' },
            ]),
            bloqueios: signal([]),
            carregando: signal(false),
            erro: signal(null),
            sucesso: signal(null),
            listarHorarios: vi.fn(),
            salvarHorarios: vi.fn(),
            listarDisponibilidade: vi.fn(() => of([])),
            salvarDisponibilidade: vi.fn(() => of([])),
            listarBloqueios: vi.fn(),
            criarBloqueio: vi.fn(),
            removerBloqueio: vi.fn(),
            limparMensagens: vi.fn(),
          },
        },
      ],
    }).compileComponents();
  }

  async function renderizar(componente: Type<unknown>) {
    await configurar();
    const fixture = TestBed.createComponent(componente);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('should show the seven weekdays and Editar horários when configured', async () => {
    const elemento = await renderizar(Horarios);
    expect(elemento.textContent).toContain('Segunda');
    expect(elemento.textContent).toContain('Domingo');
    expect(elemento.textContent).toContain('Editar horários');
    expect(elemento.textContent).not.toContain('Configurar horários');
  });

  it('should show availability form for the owner', async () => {
    const elemento = await renderizar(Disponibilidade);
    expect(elemento.querySelector('select#profissional')).not.toBeNull();
    expect(elemento.textContent).toContain('Salvar disponibilidade');
  });

  it('should save weekly availability and keep persisted values in the form', async () => {
    await configurar();
    const fixture = TestBed.createComponent(Disponibilidade);
    const componente = fixture.componentInstance;
    const servico = TestBed.inject(ConfiguracoesService);
    const salvarDisponibilidade = vi.mocked(servico.salvarDisponibilidade);
    const resposta = [{ id: 'j1', diaSemana: 1, iniciaEm: '08:00:00', terminaEm: '18:30:00' }];
    salvarDisponibilidade.mockReturnValue(of(resposta));

    await fixture.whenStable();
    fixture.detectChanges();

    componente.definirHorario(1, 'iniciaEm', '08:00');
    componente.definirHorario(1, 'terminaEm', '18:30');
    componente.salvar();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(salvarDisponibilidade).toHaveBeenCalledWith('b1', 'p1', [
      { diaSemana: 1, iniciaEm: '08:00:00', terminaEm: '18:30:00' },
    ]);
    const segunda = componente.formulario().find((dia) => dia.diaSemana === 1);
    expect(segunda?.iniciaEm).toBe('08:00');
    expect(segunda?.terminaEm).toBe('18:30');
  });

  it('should not wipe edited availability when disponibilidade state changes in background', async () => {
    await configurar();
    const fixture = TestBed.createComponent(Disponibilidade);
    const componente = fixture.componentInstance;
    const servico = TestBed.inject(ConfiguracoesService);

    await fixture.whenStable();
    fixture.detectChanges();

    componente.definirHorario(1, 'iniciaEm', '08:00');
    componente.definirHorario(1, 'terminaEm', '18:30');

    // Simula recarregamento em segundo plano que antes limpava o formulǭrio.
    (servico.disponibilidade as unknown as ReturnType<typeof signal>).set([]);
    await fixture.whenStable();
    fixture.detectChanges();

    const segunda = componente.formulario().find((dia) => dia.diaSemana === 1);
    expect(segunda?.iniciaEm).toBe('08:00');
    expect(segunda?.terminaEm).toBe('18:30');
  });

  it('should show empty state for blocks', async () => {
    const elemento = await renderizar(Bloqueios);
    expect(elemento.textContent).toContain('Nenhum bloqueio');
    expect(elemento.textContent).toContain('Adicionar bloqueio');
  });

  it('should edit, cancel and save opening hours', async () => {
    await configurar();
    const fixture = TestBed.createComponent(Horarios);
    const componente = fixture.componentInstance;
    const servico = TestBed.inject(ConfiguracoesService);
    const salvar = vi.mocked(servico.salvarHorarios);
    await fixture.whenStable();

    componente.iniciarEdicao();
    expect(componente.editando()).toBe(true);
    expect(componente.rascunho()).toHaveLength(semana.length);
    expect(componente.rascunho()[0]).not.toBe(semana[0]);

    componente.alternarFechado(1, true);
    expect(componente.rascunho()[0].fechado).toBe(true);
    componente.alternarFechado(99, true);
    expect(componente.rascunho().every((dia) => dia.diaSemana !== 99)).toBe(true);

    componente.definirHorario(7, 'abreAs', '08:00');
    componente.definirHorario(7, 'fechaAs', '');
    const domingo = () => componente.rascunho().find((dia) => dia.diaSemana === 7)!;
    expect(domingo().abreAs).toBe('08:00');
    expect(domingo().fechaAs).toBeNull();

    expect(componente.horaTela('09:00:00')).toBe('09:00');
    expect(componente.horaTela(null)).toBe('');

    componente.salvar();
    expect(salvar).toHaveBeenCalledWith('b1', expect.any(Array), expect.any(Function));
    const enviado = salvar.mock.calls[0][1];
    expect(enviado).toHaveLength(7);
    expect(enviado[0]).toEqual({
      diaSemana: 1,
      abreAs: '09:00:00',
      fechaAs: '18:00:00',
      fechado: true,
    });
    expect(enviado[6]).toEqual({
      diaSemana: 7,
      abreAs: '08:00:00',
      fechaAs: null,
      fechado: true,
    });
    const concluido = salvar.mock.calls[0][2];
    concluido?.();
    expect(componente.editando()).toBe(false);
    expect(componente.rascunho()).toEqual([]);
  });

  it('should show Configurar horários when API returns empty list and open form on click', async () => {
    await configurar();
    const servico = TestBed.inject(ConfiguracoesService) as unknown as {
      horarios: { set(valor: unknown[]): void };
    };
    servico.horarios.set([]);

    const fixture = TestBed.createComponent(Horarios);
    await fixture.whenStable();
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;

    expect(elemento.textContent).toContain('Nenhum horário configurado');
    expect(elemento.textContent).toContain('Configurar horários');
    expect(elemento.textContent).not.toContain('Editar horários');

    const botao = Array.from(elemento.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('Configurar horários'),
    );
    expect(botao).toBeTruthy();
    botao!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.editando()).toBe(true);
    expect(elemento.textContent).not.toContain('Nenhum horário configurado');
    expect(elemento.querySelectorAll('input[type="time"]')).toHaveLength(14);
    expect(elemento.textContent).toContain('Salvar horários');
    expect(elemento.textContent).toContain('Cancelar');
    expect(fixture.componentInstance.rascunho()).toHaveLength(7);
    expect(fixture.componentInstance.rascunho().every((dia) => dia.fechado)).toBe(true);
  });

  it('should open edit form with persisted hours on Editar horários click', async () => {
    await configurar();
    const fixture = TestBed.createComponent(Horarios);
    await fixture.whenStable();
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;

    const botao = Array.from(elemento.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('Editar horários'),
    );
    expect(botao).toBeTruthy();
    botao!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.editando()).toBe(true);
    expect(elemento.textContent).not.toContain('Nenhum horário configurado');
    expect(elemento.querySelectorAll('input[type="time"]').length).toBeGreaterThan(0);
    expect(fixture.componentInstance.rascunho()).toHaveLength(7);
    const segunda = fixture.componentInstance.rascunho().find((dia) => dia.diaSemana === 1)!;
    expect(segunda.abreAs).toBe('09:00:00');
    expect(segunda.fechaAs).toBe('18:00:00');
    expect(segunda.fechado).toBe(false);
  });

  it('should allow editing opening hours from the empty state and save seven days', async () => {
    await configurar();
    const servico = TestBed.inject(ConfiguracoesService) as unknown as {
      horarios: { set(valor: unknown[]): void };
    };
    servico.horarios.set([]);

    const fixture = TestBed.createComponent(Horarios);
    await fixture.whenStable();
    fixture.detectChanges();

    fixture.componentInstance.iniciarEdicao();
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    expect(elemento.querySelectorAll('input[type="time"]')).toHaveLength(14);
    expect(elemento.textContent).toContain('Salvar horários');
    expect(fixture.componentInstance.rascunho()).toHaveLength(7);
    expect(fixture.componentInstance.rascunho().every((dia) => dia.fechado)).toBe(true);

    fixture.componentInstance.salvar();
    const salvar = vi.mocked(TestBed.inject(ConfiguracoesService).salvarHorarios);
    expect(salvar).toHaveBeenCalledWith(
      'b1',
      expect.arrayContaining([expect.objectContaining({ diaSemana: 7, fechado: true })]),
      expect.any(Function),
    );
    expect(salvar.mock.calls[0][1]).toHaveLength(7);
    salvar.mock.calls[0][2]?.();
    expect(fixture.componentInstance.editando()).toBe(false);
  });

  it('should keep form and data when save fails', async () => {
    await configurar();
    const servico = TestBed.inject(ConfiguracoesService) as unknown as {
      salvarHorarios: ReturnType<typeof vi.fn>;
      erro: { set(valor: string | null): void };
    };

    servico.salvarHorarios.mockImplementation(() => {
      servico.erro.set('Erro ao salvar.');
    });

    const fixture = TestBed.createComponent(Horarios);
    await fixture.whenStable();
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;

    fixture.componentInstance.iniciarEdicao();
    fixture.detectChanges();
    fixture.componentInstance.definirHorario(1, 'abreAs', '08:00');

    fixture.componentInstance.salvar();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.editando()).toBe(true);
    expect(elemento.querySelectorAll('input[type="time"]').length).toBeGreaterThan(0);
    expect(fixture.componentInstance.rascunho().find((d) => d.diaSemana === 1)?.abreAs).toBe(
      '08:00',
    );
    expect(elemento.textContent).toContain('Erro ao salvar.');
  });

  it('should not request hours without an active barbearia', async () => {
    await configurar();
    const barbearias = TestBed.inject(BarbeariaService) as unknown as {
      barbeariaId: { set(valor: string | null): void };
    };
    barbearias.barbeariaId.set(null);

    const fixture = TestBed.createComponent(Horarios);
    await fixture.whenStable();

    expect(vi.mocked(TestBed.inject(ConfiguracoesService).listarHorarios)).not.toHaveBeenCalled();
    fixture.componentInstance.salvar();
    expect(vi.mocked(TestBed.inject(ConfiguracoesService).salvarHorarios)).not.toHaveBeenCalled();
  });

  it('should load the barbearia when only its id is known', async () => {
    await configurar();
    const barbearias = TestBed.inject(BarbeariaService) as unknown as {
      barbearia: { set(valor: unknown): void };
    };
    barbearias.barbearia.set(null);

    const fixture = TestBed.createComponent(Horarios);
    await fixture.whenStable();

    expect(vi.mocked(TestBed.inject(BarbeariaService).obter)).toHaveBeenCalledWith('b1');
    expect(vi.mocked(TestBed.inject(ConfiguracoesService).listarHorarios)).toHaveBeenCalledWith(
      'b1',
    );

    fixture.componentInstance.iniciarEdicao();
    fixture.componentInstance.definirHorario(99, 'abreAs', '10:00');
    expect(fixture.componentInstance.rascunho().every((dia) => dia.diaSemana !== 99)).toBe(true);

    fixture.componentInstance.cancelar();
    expect(fixture.componentInstance.editando()).toBe(false);
  });

  it('should not have critical axe violations on opening hours', async () => {
    expect(await violacoesCriticas(await renderizar(Horarios))).toEqual([]);
  });
});

describe('Autorização de configuração', () => {
  interface Cenario {
    contaTipo: string;
    vinculo: { cargo: string; profissionalId: string; barbeariaId: string } | null;
    barbearia: { id?: string; codigoConvite: string | null; fusoHorarioId?: string } | null;
    barbeariaId: string | null;
  }

  async function montar(cenario: Cenario) {
    await TestBed.configureTestingModule({
      imports: [Horarios, Disponibilidade, Bloqueios],
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: AuthService,
          useValue: { conta: signal({ tipo: cenario.contaTipo }), erro: signal(null) },
        },
        {
          provide: BarbeariaService,
          useValue: {
            barbeariaId: signal(cenario.barbeariaId),
            barbearia: signal(cenario.barbearia),
            vinculo: signal(cenario.vinculo),
            profissionais: signal([
              { id: 'p1', nomeCompleto: 'Dono', telefone: null, situacao: 'Ativo' },
              { id: 'p2', nomeCompleto: 'Barbeiro', telefone: null, situacao: 'Ativo' },
            ]),
            obter: vi.fn(),
            listarProfissionais: vi.fn(),
            carregando: signal(false),
            erro: signal(null),
          },
        },
        {
          provide: ConfiguracoesService,
          useValue: {
            horarios: signal([]),
            disponibilidade: signal([]),
            bloqueios: signal([]),
            carregando: signal(false),
            erro: signal(null),
            sucesso: signal(null),
            listarHorarios: vi.fn(),
            salvarHorarios: vi.fn(),
            listarDisponibilidade: vi.fn(() => of([])),
            salvarDisponibilidade: vi.fn(() => of([])),
            listarBloqueios: vi.fn(),
            criarBloqueio: vi.fn(),
            removerBloqueio: vi.fn(),
            limparMensagens: vi.fn(),
          },
        },
      ],
    }).compileComponents();
  }

  async function renderizar<T>(componente: Type<T>) {
    const fixture = TestBed.createComponent(componente);
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, elemento: fixture.nativeElement as HTMLElement };
  }

  const barbeariaB1 = { id: 'b1', codigoConvite: 'ABC23456', fusoHorarioId: 'America/Sao_Paulo' };
  const vinculoProprietario = { cargo: 'Proprietario', profissionalId: 'p1', barbeariaId: 'b1' };
  const vinculoBarbeiro = { cargo: 'Barbeiro', profissionalId: 'p2', barbeariaId: 'b1' };

  it('proprietário com vínculo e barbearia carregada é reconhecido', async () => {
    await montar({
      contaTipo: 'Professional',
      vinculo: vinculoProprietario,
      barbearia: barbeariaB1,
      barbeariaId: 'b1',
    });
    const { elemento } = await renderizar(Horarios);
    expect(elemento.textContent).toContain('Configurar horários');
    expect(TestBed.createComponent(Horarios).componentInstance.eProprietario()).toBe(true);
  });

  it('proprietário com vínculo e barbearia null é reconhecido (sessão restaurada)', async () => {
    await montar({
      contaTipo: 'Professional',
      vinculo: vinculoProprietario,
      barbearia: null,
      barbeariaId: 'b1',
    });
    const { fixture, elemento } = await renderizar(Horarios);
    expect(fixture.componentInstance.eProprietario()).toBe(true);
    expect(elemento.textContent).toContain('Configurar horários');
  });

  it('barbeiro com vínculo e barbearia carregada não é proprietário', async () => {
    await montar({
      contaTipo: 'Professional',
      vinculo: vinculoBarbeiro,
      barbearia: { id: 'b1', codigoConvite: null, fusoHorarioId: 'America/Sao_Paulo' },
      barbeariaId: 'b1',
    });
    const { fixture, elemento } = await renderizar(Horarios);
    expect(fixture.componentInstance.eProprietario()).toBe(false);
    expect(elemento.textContent).not.toContain('Configurar horários');
    expect(elemento.textContent).not.toContain('Editar horários');
  });

  it('barbeiro com vínculo e barbearia null não é proprietário', async () => {
    await montar({
      contaTipo: 'Professional',
      vinculo: vinculoBarbeiro,
      barbearia: null,
      barbeariaId: 'b1',
    });
    const { fixture, elemento } = await renderizar(Horarios);
    expect(fixture.componentInstance.eProprietario()).toBe(false);
    expect(elemento.textContent).not.toContain('Configurar horários');
  });

  it('barbeiro com vínculo atual não ganha privilégio por barbearia antiga com codigoConvite', async () => {
    await montar({
      contaTipo: 'Professional',
      vinculo: { cargo: 'Barbeiro', profissionalId: 'p2', barbeariaId: 'b2' },
      barbearia: { id: 'b1', codigoConvite: 'ABC23456', fusoHorarioId: 'America/Sao_Paulo' },
      barbeariaId: 'b2',
    });
    const horarios = await renderizar(Horarios);
    expect(horarios.fixture.componentInstance.eProprietario()).toBe(false);
    expect(horarios.elemento.textContent).not.toContain('Configurar horários');

    const disponibilidade = TestBed.createComponent(Disponibilidade);
    await disponibilidade.whenStable();
    disponibilidade.detectChanges();
    expect(disponibilidade.componentInstance.eProprietario()).toBe(false);
    expect(
      (disponibilidade.nativeElement as HTMLElement).querySelector('select#profissional'),
    ).toBeNull();

    const bloqueios = TestBed.createComponent(Bloqueios);
    await bloqueios.whenStable();
    bloqueios.detectChanges();
    expect(bloqueios.componentInstance.eProprietario()).toBe(false);
    expect(
      (bloqueios.nativeElement as HTMLElement).querySelector('select#profissional'),
    ).toBeNull();
  });

  it('usuário sem vínculo e sem barbearia válida não é proprietário', async () => {
    await montar({
      contaTipo: 'Professional',
      vinculo: null,
      barbearia: null,
      barbeariaId: null,
    });
    expect(TestBed.createComponent(Horarios).componentInstance.eProprietario()).toBe(false);
    expect(TestBed.createComponent(Disponibilidade).componentInstance.eProprietario()).toBe(false);
    expect(TestBed.createComponent(Bloqueios).componentInstance.eProprietario()).toBe(false);
  });

  it('troca de proprietário para barbeiro em outra barbearia não concede privilégios', async () => {
    const vinculo = signal<{ cargo: string; profissionalId: string; barbeariaId: string } | null>(
      vinculoProprietario,
    );
    const barbearia = signal<{
      id: string;
      codigoConvite: string | null;
      fusoHorarioId: string;
    } | null>(barbeariaB1);
    const barbeariaId = signal<string | null>('b1');

    await TestBed.configureTestingModule({
      imports: [Horarios, Disponibilidade, Bloqueios],
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: AuthService,
          useValue: { conta: signal({ tipo: 'Professional' }), erro: signal(null) },
        },
        {
          provide: BarbeariaService,
          useValue: {
            barbeariaId,
            barbearia,
            vinculo,
            profissionais: signal([
              { id: 'p2', nomeCompleto: 'Barbeiro', telefone: null, situacao: 'Ativo' },
            ]),
            obter: vi.fn(),
            listarProfissionais: vi.fn(),
            carregando: signal(false),
            erro: signal(null),
          },
        },
        {
          provide: ConfiguracoesService,
          useValue: {
            horarios: signal([]),
            disponibilidade: signal([]),
            bloqueios: signal([]),
            carregando: signal(false),
            erro: signal(null),
            sucesso: signal(null),
            listarHorarios: vi.fn(),
            salvarHorarios: vi.fn(),
            listarDisponibilidade: vi.fn(() => of([])),
            salvarDisponibilidade: vi.fn(() => of([])),
            listarBloqueios: vi.fn(),
            criarBloqueio: vi.fn(),
            removerBloqueio: vi.fn(),
            limparMensagens: vi.fn(),
          },
        },
      ],
    }).compileComponents();

    const horarios = TestBed.createComponent(Horarios);
    await horarios.whenStable();
    horarios.detectChanges();
    expect(horarios.componentInstance.eProprietario()).toBe(true);

    vinculo.set({ cargo: 'Barbeiro', profissionalId: 'p2', barbeariaId: 'b2' });
    barbeariaId.set('b2');
    barbearia.set(null);
    await horarios.whenStable();
    horarios.detectChanges();

    expect(horarios.componentInstance.eProprietario()).toBe(false);
    expect((horarios.nativeElement as HTMLElement).textContent).not.toContain(
      'Configurar horários',
    );
  });

  it('restauração com múltiplos vínculos só concede privilégios após vínculo selecionado', async () => {
    const vinculo = signal<{ cargo: string; profissionalId: string; barbeariaId: string } | null>(
      null,
    );
    const barbearia = signal<{
      id: string;
      codigoConvite: string | null;
      fusoHorarioId: string;
    } | null>(null);
    const barbeariaId = signal<string | null>(null);

    await TestBed.configureTestingModule({
      imports: [Horarios],
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: AuthService,
          useValue: { conta: signal({ tipo: 'Professional' }), erro: signal(null) },
        },
        {
          provide: BarbeariaService,
          useValue: {
            barbeariaId,
            barbearia,
            vinculo,
            profissionais: signal([]),
            obter: vi.fn(),
            listarProfissionais: vi.fn(),
            carregando: signal(false),
            erro: signal(null),
          },
        },
        {
          provide: ConfiguracoesService,
          useValue: {
            horarios: signal([]),
            disponibilidade: signal([]),
            bloqueios: signal([]),
            carregando: signal(false),
            erro: signal(null),
            sucesso: signal(null),
            listarHorarios: vi.fn(),
            salvarHorarios: vi.fn(),
            listarDisponibilidade: vi.fn(() => of([])),
            salvarDisponibilidade: vi.fn(() => of([])),
            listarBloqueios: vi.fn(),
            criarBloqueio: vi.fn(),
            removerBloqueio: vi.fn(),
            limparMensagens: vi.fn(),
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(Horarios);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.componentInstance.eProprietario()).toBe(false);

    vinculo.set({ cargo: 'Proprietario', profissionalId: 'p1', barbeariaId: 'b1' });
    barbeariaId.set('b1');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.eProprietario()).toBe(true);
  });

  it('sem vínculo, fallback por codigoConvite só vale para barbearia selecionada', async () => {
    await montar({
      contaTipo: 'Professional',
      vinculo: null,
      barbearia: { id: 'b1', codigoConvite: 'ABC23456', fusoHorarioId: 'America/Sao_Paulo' },
      barbeariaId: 'b1',
    });
    expect(TestBed.createComponent(Horarios).componentInstance.eProprietario()).toBe(true);

    TestBed.resetTestingModule();
    await montar({
      contaTipo: 'Professional',
      vinculo: null,
      barbearia: { id: 'b1', codigoConvite: 'ABC23456', fusoHorarioId: 'America/Sao_Paulo' },
      barbeariaId: 'b2',
    });
    expect(TestBed.createComponent(Horarios).componentInstance.eProprietario()).toBe(false);
  });
});
