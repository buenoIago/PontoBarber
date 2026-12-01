import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { finalize, type Observable } from 'rxjs';

import { ErroApi } from '../core/http/erro-api';
import {
  type Barbearia,
  type BarbeariaDisponivel,
  type CriarBarbearia,
  type DadosAgendamentoPublico,
  type Profissional,
  type Vinculo,
} from './barbearia.models';

/** Estado e acesso aos endpoints de barbearia e profissionais (Tasks 4.1 a 4.4). */
@Injectable({ providedIn: 'root' })
export class BarbeariaService {
  private readonly http = inject(HttpClient);

  private readonly barbeariaState = signal<Barbearia | null>(null);
  private readonly barbeariaIdState = signal<string | null>(null);
  private readonly vinculoState = signal<Vinculo | null>(null);
  private readonly vinculosDisponiveisState = signal<Vinculo[]>([]);
  private readonly profissionaisState = signal<Profissional[]>([]);
  private readonly dadosPublicosState = signal<DadosAgendamentoPublico | null>(null);
  private readonly disponiveisState = signal<BarbeariaDisponivel[]>([]);
  private readonly carregandoState = signal(false);
  private readonly erroState = signal<string | null>(null);

  readonly barbearia = this.barbeariaState.asReadonly();
  readonly barbeariaId = this.barbeariaIdState.asReadonly();
  readonly vinculo = this.vinculoState.asReadonly();
  readonly vinculosDisponiveis = this.vinculosDisponiveisState.asReadonly();
  readonly profissionais = this.profissionaisState.asReadonly();
  readonly dadosPublicos = this.dadosPublicosState.asReadonly();
  readonly disponiveis = this.disponiveisState.asReadonly();
  readonly carregando = this.carregandoState.asReadonly();
  readonly erro = this.erroState.asReadonly();

  criar(dados: CriarBarbearia): void {
    this.executar(
      () =>
        this.http.post<Barbearia>('/api/v1/barbearias', dados, {
          withCredentials: true,
        }),
      (resposta) => {
        this.barbeariaState.set(resposta);
        this.barbeariaIdState.set(resposta.id);
        this.profissionaisState.set([]);
      },
    );
  }

  entrar(codigoConvite: string): void {
    this.executar(
      () =>
        this.http.post<Vinculo>(
          '/api/v1/barbearias/entrar',
          { codigoConvite },
          { withCredentials: true },
        ),
      (resposta) => {
        this.vinculoState.set(resposta);
        this.barbeariaIdState.set(resposta.barbeariaId);
        this.listarProfissionais(resposta.barbeariaId);
      },
    );
  }

  /** Reidrata o tenant a partir dos vínculos ativos devolvidos por /auth/me. */
  restaurarVinculos(vinculos: Vinculo[]): void {
    const ativos = vinculos.filter((vinculo) => vinculo.situacao === 'Ativo');
    this.vinculosDisponiveisState.set(ativos);

    if (ativos.length === 1) {
      this.selecionarVinculo(ativos[0]);
      return;
    }

    // Nenhum vínculo ou mais de um: não escolher barbearia arbitrariamente.
    this.vinculoState.set(null);
    this.barbeariaIdState.set(null);
    this.barbeariaState.set(null);
    this.dadosPublicosState.set(null);
    this.profissionaisState.set([]);
  }

  /** Seleção explícita quando o usuário possui mais de um vínculo ativo. */
  selecionarVinculo(vinculo: Vinculo): void {
    const mudouBarbearia = this.barbeariaIdState() !== vinculo.barbeariaId;
    this.vinculoState.set(vinculo);
    this.barbeariaIdState.set(vinculo.barbeariaId);

    if (mudouBarbearia) {
      this.barbeariaState.set(null);
      this.dadosPublicosState.set(null);
      this.profissionaisState.set([]);
    }
  }

  selecionar(barbeariaId: string): void {
    this.barbeariaIdState.set(barbeariaId);
  }

  obter(barbeariaId: string): void {
    this.executar(
      () =>
        this.http.get<Barbearia>(`/api/v1/barbearias/${barbeariaId}`, {
          withCredentials: true,
        }),
      (resposta) => {
        // O código de convite só é devolvido ao proprietário (Task 4.2).
        this.barbeariaState.set(resposta);
        this.barbeariaIdState.set(barbeariaId);
      },
    );
  }

  /** Lista de barbearias que podem receber agendamentos do cliente. */
  listarDisponiveis(): void {
    this.executar(
      () =>
        this.http.get<BarbeariaDisponivel[]>('/api/v1/barbearias/disponiveis', {
          withCredentials: true,
        }),
      (resposta) => this.disponiveisState.set(resposta),
      () => this.disponiveisState.set([]),
    );
  }

  /** Leitura permitida ao cliente autenticado para montar o agendamento. */
  obterDadosAgendamentoPublico(
    barbeariaId: string,
    concluido?: (resposta: DadosAgendamentoPublico) => void,
    falha?: (mensagem: string) => void,
  ): void {
    this.executar(
      () =>
        this.http.get<DadosAgendamentoPublico>(
          `/api/v1/barbearias/${barbeariaId}/agendamento-publico`,
          { withCredentials: true },
        ),
      (resposta) => {
        this.dadosPublicosState.set(resposta);
        this.barbeariaIdState.set(resposta.barbeariaId);
        concluido?.(resposta);
      },
      falha,
    );
  }

  /** Descarta qualquer seleção/consulta anterior antes de uma nova tentativa. */
  limparSelecaoPublica(): void {
    this.barbeariaIdState.set(null);
    this.barbeariaState.set(null);
    this.dadosPublicosState.set(null);
    this.profissionaisState.set([]);
    this.erroState.set(null);
  }

  listarProfissionais(barbeariaId = this.barbeariaIdState()): void {
    if (!barbeariaId) return;

    this.executar(
      () =>
        this.http.get<Profissional[]>(`/api/v1/barbearias/${barbeariaId}/profissionais`, {
          withCredentials: true,
        }),
      (resposta) => this.profissionaisState.set(resposta),
    );
  }

  atualizarDados(
    barbeariaId: string,
    profissionalId: string,
    dados: { nomeCompleto: string; telefone: string | null },
  ): void {
    this.executar(
      () =>
        this.http.put(`/api/v1/barbearias/${barbeariaId}/profissionais/${profissionalId}`, dados, {
          withCredentials: true,
        }),
      () => this.listarProfissionais(barbeariaId),
    );
  }

  alterarStatus(barbeariaId: string, profissionalId: string, ativo: boolean): void {
    this.executar(
      () =>
        this.http.patch(
          `/api/v1/barbearias/${barbeariaId}/profissionais/${profissionalId}/status`,
          { ativo },
          { withCredentials: true },
        ),
      () => this.listarProfissionais(barbeariaId),
    );
  }

  /** Remove todo o estado de tenant ao trocar de conta (logout/login). */
  limpar(): void {
    this.barbeariaState.set(null);
    this.barbeariaIdState.set(null);
    this.vinculoState.set(null);
    this.vinculosDisponiveisState.set([]);
    this.profissionaisState.set([]);
    this.dadosPublicosState.set(null);
    this.disponiveisState.set([]);
    this.erroState.set(null);
  }

  limparErro(): void {
    this.erroState.set(null);
  }

  private executar<T>(
    operacao: () => Observable<T>,
    sucesso: (resposta: T) => void,
    falha?: (mensagem: string) => void,
  ): void {
    this.erroState.set(null);
    this.carregandoState.set(true);

    operacao()
      .pipe(finalize(() => this.carregandoState.set(false)))
      .subscribe({
        next: (resposta) => sucesso(resposta),
        error: (erro: unknown) => {
          const mensagem =
            erro instanceof ErroApi ? erro.message : 'Não foi possível concluir a operação.';
          this.erroState.set(mensagem);
          falha?.(mensagem);
        },
      });
  }
}
