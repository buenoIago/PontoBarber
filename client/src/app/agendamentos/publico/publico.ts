import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';

import { BarbeariaService } from '../../barbearia/barbearia.service';
import { type BarbeariaDisponivel } from '../../barbearia/barbearia.models';
import { Button } from '../../shared/ui/button/button';
import { FormField } from '../../shared/ui/form-field/form-field';
import { AgendamentosService } from '../agendamentos.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, FormField],
  selector: 'app-agendamento-publico',
  templateUrl: './publico.html',
})
export class AgendamentoPublico implements OnInit {
  private readonly servico = inject(AgendamentosService);
  private readonly barbearias = inject(BarbeariaService);

  readonly barbeariaId = this.barbearias.barbeariaId;
  readonly servicos = this.servico.servicos;
  readonly profissionais = computed(() => this.barbearias.dadosPublicos()?.profissionais ?? []);
  readonly slots = this.servico.slots;
  readonly disponiveis = this.barbearias.disponiveis;
  readonly carregando = computed(() => this.servico.carregando() || this.barbearias.carregando());
  readonly erro = computed(() => this.servico.erro() ?? this.barbearias.erro());
  readonly sucesso = this.servico.sucesso;
  readonly nomeBarbearia = computed(
    () => this.barbearias.dadosPublicos()?.nomeBarbearia ?? 'Barbearia selecionada',
  );

  readonly servicoId = signal('');
  readonly profissionalId = signal('');
  readonly data = signal('');
  readonly horario = signal('');
  readonly observacoes = signal('');
  readonly termo = signal('');
  readonly erroBarbearia = signal<string | null>(null);

  readonly semBarbearias = computed(() => !this.carregando() && this.disponiveis().length === 0);
  readonly semResultados = computed(
    () => !this.carregando() && this.disponiveis().length > 0 && this.filtrar().length === 0,
  );

  readonly estadoLista = computed(() => {
    if (this.carregando())
      return {
        icone: 'bi bi-hourglass-split',
        titulo: 'Carregando barbearias...',
        descricao: 'Buscando as opções disponíveis para você.',
      };
    if (this.semBarbearias())
      return {
        icone: 'bi bi-shop',
        titulo: 'Nenhuma barbearia cadastrada',
        descricao: 'Ainda não há barbearias disponíveis. Volte em breve para conferir as opções.',
      };
    if (this.semResultados())
      return {
        icone: 'bi bi-search',
        titulo: 'Nenhum resultado para a pesquisa',
        descricao: 'Tente outro nome ou limpe o campo de busca.',
      };
    return null;
  });

  filtrar(): BarbeariaDisponivel[] {
    const filtro = this.termo().trim().toLocaleLowerCase('pt-BR');
    return this.disponiveis().filter((barbearia) =>
      barbearia.nome.toLocaleLowerCase('pt-BR').includes(filtro),
    );
  }

  readonly podeConfirmar = computed(
    () =>
      !!this.barbeariaId() &&
      !!this.servicoId() &&
      !!this.profissionalId() &&
      !!this.data() &&
      !!this.horario() &&
      !this.carregando(),
  );

  ngOnInit(): void {
    this.servico.limparFluxoPublico();
    this.barbearias.listarDisponiveis();
    const barbeariaId = this.barbearias.barbeariaId();
    if (barbeariaId) this.validar(barbeariaId, false);
  }

  selecionarDaLista(id: string): void {
    this.validar(id, true);
  }

  trocarBarbearia(): void {
    this.barbearias.limparSelecaoPublica();
    this.servico.limparFluxoPublico();
    this.limparFormulario();
    this.erroBarbearia.set(null);
    this.barbearias.listarDisponiveis();
  }

  selecionarData(valor: string): void {
    this.data.set(valor);
    this.horario.set('');
    this.consultar();
  }

  consultar(): void {
    const barbeariaId = this.barbearias.barbeariaId();
    if (!barbeariaId || !this.servicoId() || !this.profissionalId() || !this.data()) return;
    this.servico.consultarSlots(barbeariaId, this.servicoId(), this.profissionalId(), this.data());
  }

  confirmar(): void {
    const barbeariaId = this.barbearias.barbeariaId();
    if (!this.podeConfirmar() || !barbeariaId) return;

    this.servico.confirmar(
      barbeariaId,
      {
        profissionalId: this.profissionalId(),
        servicoId: this.servicoId(),
        iniciaEmUtc: this.horario(),
        observacoes: this.observacoes().trim() || null,
      },
      true,
      () => this.horario.set(''),
    );
  }

  formatar(instant: string): string {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: this.barbearias.dadosPublicos()?.fusoHorarioId || undefined,
    }).format(new Date(instant));
  }

  private validar(barbeariaId: string, limparAnterior: boolean): void {
    if (limparAnterior) {
      this.barbearias.limparSelecaoPublica();
      this.servico.limparFluxoPublico();
      this.limparFormulario();
    }
    this.erroBarbearia.set(null);

    this.barbearias.obterDadosAgendamentoPublico(
      barbeariaId,
      () => this.servico.listarServicos(barbeariaId),
      () =>
        this.erroBarbearia.set(
          'Não encontramos essa barbearia. Confira o nome ou escolha uma das opções disponíveis.',
        ),
    );
  }

  private limparFormulario(): void {
    this.servicoId.set('');
    this.profissionalId.set('');
    this.data.set('');
    this.horario.set('');
    this.observacoes.set('');
  }
}
