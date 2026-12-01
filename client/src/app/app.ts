import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';

import { AuthService } from './auth/auth.service';
import { Cadastro } from './auth/cadastro/cadastro';
import { Conta } from './auth/conta/conta';
import { EscolhaPerfil, type TipoPerfil } from './auth/escolha-perfil/escolha-perfil';
import { Login } from './auth/login/login';
import { VerificacaoOtp } from './auth/verificacao-otp/verificacao-otp';
import { BarbeariaService } from './barbearia/barbearia.service';
import type { Vinculo } from './barbearia/barbearia.models';
import { CadastroBarbearia } from './barbearia/cadastro-barbearia/cadastro-barbearia';
import { EntrarBarbearia } from './barbearia/entrar-barbearia/entrar-barbearia';
import { Profissionais } from './barbearia/profissionais/profissionais';
import { CatalogoServicos } from './servicos/catalogo/catalogo';
import { Agenda } from './agendamentos/agenda/agenda';
import { AgendamentoPublico } from './agendamentos/publico/publico';
import { DetalheAgendamento } from './agendamentos/detalhe/detalhe';
import { MeusAgendamentos } from './agendamentos/meus/meus';
import { Clientes } from './clientes/clientes';
import { Dashboard } from './dashboard/dashboard';
import { Notificacoes } from './notificacoes/notificacoes';
import { NotificacoesService } from './notificacoes/notificacoes.service';
import { Bloqueios } from './configuracoes/bloqueios/bloqueios';
import { Disponibilidade } from './configuracoes/disponibilidade/disponibilidade';
import { Horarios } from './configuracoes/horarios/horarios';
import { Button } from './shared/ui/button/button';

type Tela =
  | 'escolha'
  | 'cadastro'
  | 'login'
  | 'otp'
  | 'conta'
  | 'criar-barbearia'
  | 'entrar-barbearia'
  | 'profissionais'
  | 'servicos'
  | 'agenda'
  | 'agendar'
  | 'meus'
  | 'detalhe'
  | 'clientes'
  | 'dashboard'
  | 'notificacoes'
  | 'horarios'
  | 'disponibilidade'
  | 'bloqueios';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    Button,
    Cadastro,
    Conta,
    EscolhaPerfil,
    Login,
    VerificacaoOtp,
    CadastroBarbearia,
    EntrarBarbearia,
    Profissionais,
    CatalogoServicos,
    Agenda,
    AgendamentoPublico,
    DetalheAgendamento,
    MeusAgendamentos,
    Clientes,
    Dashboard,
    Notificacoes,
    Horarios,
    Disponibilidade,
    Bloqueios,
  ],
  selector: 'app-root',
  templateUrl: './app.html',
})
export class App {
  private readonly auth = inject(AuthService);
  private readonly barbearias = inject(BarbeariaService);
  private readonly notificacoes = inject(NotificacoesService);

  readonly naoLidas = this.notificacoes.naoLidas;

  private readonly telaState = signal<Tela>('escolha');
  private readonly origemDetalhe = signal<Tela>('agenda');
  private readonly perfilState = signal<TipoPerfil>('cliente');
  readonly menuAberto = signal(false);

  readonly tela = this.telaState.asReadonly();
  readonly perfil = this.perfilState.asReadonly();
  readonly conta = this.auth.conta;
  readonly erro = this.auth.erro;
  readonly vinculosDisponiveis = this.barbearias.vinculosDisponiveis;
  readonly barbeariaId = this.barbearias.barbeariaId;

  readonly exibirConta = computed(() => this.conta() !== null);
  readonly telaAtiva = computed(() =>
    this.telaState() === 'detalhe' ? this.origemDetalhe() : this.telaState(),
  );
  readonly eProfissional = computed(() => this.conta()?.tipo === 'Professional');
  readonly eProprietario = computed(
    () => this.eProfissional() && this.barbearias.barbearia()?.codigoConvite != null,
  );

  constructor() {
    this.auth.carregarConta();
    effect(() => {
      if (!this.exibirConta()) {
        this.notificacoes.pararPolling();
        const atual = untracked(() => this.telaState());
        if (atual !== 'escolha' && atual !== 'cadastro' && atual !== 'login' && atual !== 'otp')
          this.telaState.set('escolha');
        return;
      }
      this.notificacoes.iniciarPolling();
      const atual = this.telaState();
      if (atual === 'escolha' || atual === 'cadastro' || atual === 'login' || atual === 'otp') {
        // Profissionais entram no dashboard; clientes seguem na área do cliente.
        const destino: Tela = this.conta()?.tipo === 'Professional' ? 'dashboard' : 'conta';
        this.telaState.set(destino);
      }
    });

    // A transição só acontece após a confirmação do envio pelo backend:
    // respostas de erro não abrem a tela de código.
    effect(() => {
      if (!this.auth.emailOtp()) return;
      if (untracked(() => this.telaState()) === 'login') this.telaState.set('otp');
    });
  }

  escolherPerfil(perfil: TipoPerfil): void {
    this.perfilState.set(perfil);
    this.auth.limparErro();
    this.telaState.set('cadastro');
  }

  abrirCadastro(): void {
    this.auth.limparErro();
    this.telaState.set('cadastro');
  }

  abrirLogin(): void {
    this.auth.limparErro();
    this.auth.cancelarOtp();
    this.telaState.set('login');
  }

  entrarComoProfissional(): void {
    this.perfilState.set('profissional');
    this.abrirLogin();
  }

  selecionarVinculo(vinculo: Vinculo): void {
    this.barbearias.selecionarVinculo(vinculo);
    this.auth.limparErro();
  }

  abrirEscolha(): void {
    this.auth.limparErro();
    this.telaState.set('escolha');
  }

  abrirConta(): void {
    this.auth.limparErro();
    this.telaState.set('conta');
  }

  abrirCriarBarbearia(): void {
    this.auth.limparErro();
    this.telaState.set('criar-barbearia');
  }

  abrirEntrarBarbearia(): void {
    this.auth.limparErro();
    this.telaState.set('entrar-barbearia');
  }

  abrirProfissionais(): void {
    this.auth.limparErro();
    this.telaState.set('profissionais');
  }

  abrirServicos(): void {
    this.auth.limparErro();
    this.telaState.set('servicos');
  }

  abrirAgenda(): void {
    this.auth.limparErro();
    this.telaState.set('agenda');
  }

  abrirAgendar(): void {
    this.auth.limparErro();
    this.telaState.set('agendar');
  }

  abrirNotificacoes(): void {
    this.auth.limparErro();
    this.telaState.set('notificacoes');
  }

  abrirDashboard(): void {
    this.auth.limparErro();
    this.telaState.set('dashboard');
  }

  abrirClientes(): void {
    this.auth.limparErro();
    this.telaState.set('clientes');
  }

  abrirMeus(): void {
    this.auth.limparErro();
    this.telaState.set('meus');
  }

  abrirDetalheDaAgenda(): void {
    this.origemDetalhe.set('agenda');
    this.telaState.set('detalhe');
  }

  abrirDetalheDosMeus(): void {
    this.origemDetalhe.set('meus');
    this.telaState.set('detalhe');
  }

  voltarDeDetalhe(): void {
    this.telaState.set(this.origemDetalhe());
  }

  abrirHorarios(): void {
    this.auth.limparErro();
    this.telaState.set('horarios');
  }

  abrirDisponibilidade(): void {
    this.auth.limparErro();
    this.telaState.set('disponibilidade');
  }

  abrirBloqueios(): void {
    this.auth.limparErro();
    this.telaState.set('bloqueios');
  }

  alternarMenu(): void {
    this.menuAberto.update((aberto) => !aberto);
  }

  fecharMenu(): void {
    this.menuAberto.set(false);
  }

  sair(): void {
    this.fecharMenu();
    this.auth.sair(() => this.telaState.set('escolha'));
  }
}
