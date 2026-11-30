import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';

import { AuthService } from '../../auth/auth.service';
import { BarbeariaService } from '../../barbearia/barbearia.service';
import { type BarbeariaDisponivel } from '../../barbearia/barbearia.models';
import { Button } from '../../shared/ui/button/button';
import { FormField } from '../../shared/ui/form-field/form-field';
import { Table } from '../../shared/ui/table/table';
import { type Servico } from '../servicos.models';
import { ServicosService } from '../servicos.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, FormField, Table],
  selector: 'app-catalogo-servicos',
  templateUrl: './catalogo.html',
})
export class CatalogoServicos {
  private readonly servicos = inject(ServicosService);
  private readonly barbearias = inject(BarbeariaService);
  private readonly auth = inject(AuthService);

  readonly barbeariaId = this.barbearias.barbeariaId;
  readonly barbearia = this.barbearias.barbearia;
  readonly servicosDaBarbearia = this.servicos.servicos;
  readonly carregando = this.servicos.carregando;
  readonly erro = computed(() => this.servicos.erro() ?? this.barbearias.erro());

  readonly eCliente = computed(() => this.auth.conta()?.tipo === 'Customer');
  readonly eProprietario = computed(
    () => !this.eCliente() && this.barbearia()?.codigoConvite != null,
  );
  readonly eBarbeiro = computed(() => !this.eCliente() && !this.eProprietario());

  readonly disponiveis = this.barbearias.disponiveis;
  readonly termo = signal('');
  readonly erroBarbearia = signal<string | null>(null);
  readonly semBarbearias = computed(() => !this.carregando() && this.disponiveis().length === 0);
  readonly semResultados = computed(
    () => !this.carregando() && this.disponiveis().length > 0 && this.filtrar().length === 0,
  );

  readonly contextoBarbearia = computed(
    () =>
      this.barbearia()?.nome ??
      this.barbearias.dadosPublicos()?.nomeBarbearia ??
      'Barbearia selecionada',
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
        descricao: 'Assim que uma barbearia estiver disponível, seus serviços aparecerão aqui.',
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

  readonly sucesso = signal<string | null>(null);
  readonly criando = signal(false);
  readonly editandoId = signal<string | null>(null);
  readonly nome = signal('');
  readonly duracao = signal(0);
  readonly preco = signal(0);
  readonly ativo = signal(true);
  constructor() {
    effect(() => {
      if (this.eCliente()) this.barbearias.listarDisponiveis();
    });
    effect(() => {
      const barbeariaId = this.barbeariaId();
      if (barbeariaId) this.servicos.listar(barbeariaId);
    });
  }

  selecionarDaLista(id: string): void {
    this.validar(id);
  }

  trocarBarbearia(): void {
    this.barbearias.limparSelecaoPublica();
    this.servicos.limpar();
    this.limparFormulario();
    this.sucesso.set(null);
    this.erroBarbearia.set(null);
    this.barbearias.listarDisponiveis();
  }

  private validar(id: string): void {
    this.barbearias.limparSelecaoPublica();
    this.servicos.limpar();
    this.limparFormulario();
    this.sucesso.set(null);
    this.erroBarbearia.set(null);

    this.barbearias.obterDadosAgendamentoPublico(id, undefined, () =>
      this.erroBarbearia.set(
        'Não encontramos essa barbearia. Confira o nome ou escolha uma das opções disponíveis.',
      ),
    );
  }

  recarregar(): void {
    const barbeariaId = this.barbeariaId();
    if (barbeariaId) this.servicos.listar(barbeariaId);
  }

  iniciarCriacao(): void {
    this.limparFormulario();
    this.criando.set(true);
  }

  iniciarEdicao(servico: Servico): void {
    this.sucesso.set(null);
    this.criando.set(false);
    this.editandoId.set(servico.id);
    this.nome.set(servico.nome);
    this.duracao.set(servico.duracaoMinutos);
    this.preco.set(servico.preco ?? 0);
    this.ativo.set(servico.ativo);
  }

  cancelar(): void {
    this.limparFormulario();
  }

  salvar(): void {
    const barbeariaId = this.barbeariaId();
    const duracao = this.duracao();
    const preco = this.preco();

    if (duracao <= 0 || preco < 0 || (!this.eBarbeiro() && !this.nome().trim())) return;

    const editando = this.editandoId();
    const dados = this.eBarbeiro()
      ? { duracaoMinutos: duracao, preco }
      : { nome: this.nome().trim(), duracaoMinutos: duracao, preco, ativo: this.ativo() };

    if (!barbeariaId) return;
    const concluido = () => {
      this.limparFormulario();
      this.sucesso.set('Serviço salvo com sucesso.');
    };

    if (editando) this.servicos.atualizar(barbeariaId, editando, dados, concluido);
    else this.servicos.criar(barbeariaId, dados, concluido);
  }

  remover(servico: Servico): void {
    const barbeariaId = this.barbeariaId();
    if (!barbeariaId) return;

    this.sucesso.set(null);
    this.servicos.remover(barbeariaId, servico.id, () =>
      this.sucesso.set('Serviço removido da oferta.'),
    );
  }

  precoTexto(servico: Servico): string {
    return servico.preco === null ? 'Não definido' : `R$ ${servico.preco.toFixed(2)}`;
  }

  private limparFormulario(): void {
    this.criando.set(false);
    this.editandoId.set(null);
    this.nome.set('');
    this.duracao.set(0);
    this.preco.set(0);
    this.ativo.set(true);
  }
}
