import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';

import { AuthService } from '../../auth/auth.service';
import { BarbeariaService } from '../../barbearia/barbearia.service';
import { Button } from '../../shared/ui/button/button';
import { DIAS_SEMANA, type DiaFuncionamento } from '../configuracoes.models';
import { ConfiguracoesService } from '../configuracoes.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button],
  selector: 'app-horarios-config',
  templateUrl: './horarios.html',
})
export class Horarios implements OnInit {
  private readonly servico = inject(ConfiguracoesService);
  private readonly barbearias = inject(BarbeariaService);
  private readonly auth = inject(AuthService);

  readonly dias = DIAS_SEMANA;
  readonly horarios = this.servico.horarios;
  readonly carregando = this.servico.carregando;
  readonly erro = this.servico.erro;
  readonly sucesso = this.servico.sucesso;

  readonly eProprietario = computed(() => {
    const conta = this.auth.conta();
    if (conta?.tipo !== 'Professional') return false;

    const vinculo = this.barbearias.vinculo();
    if (vinculo) return vinculo.cargo === 'Proprietario';

    const barbearia = this.barbearias.barbearia();
    const barbeariaId = this.barbearias.barbeariaId();
    return barbearia != null && barbearia.id === barbeariaId && barbearia.codigoConvite != null;
  });

  readonly editando = signal(false);
  readonly rascunho = signal<DiaFuncionamento[]>([]);

  ngOnInit(): void {
    this.servico.limparMensagens();
    const barbeariaId = this.barbearias.barbeariaId();
    if (!barbeariaId) return;

    if (!this.barbearias.barbearia()) this.barbearias.obter(barbeariaId);
    this.servico.listarHorarios(barbeariaId);
  }

  iniciarEdicao(): void {
    this.servico.limparMensagens();
    const salvos = this.horarios();
    this.rascunho.set(
      salvos.length === 7
        ? salvos.map((dia) => ({ ...dia }))
        : DIAS_SEMANA.map((dia) => ({
            diaSemana: dia.numero,
            abreAs: null,
            fechaAs: null,
            fechado: true,
          })),
    );
    this.editando.set(true);
  }

  cancelar(): void {
    this.editando.set(false);
    this.rascunho.set([]);
  }

  salvar(): void {
    const barbeariaId = this.barbearias.barbeariaId();
    if (!barbeariaId) return;

    const dias = this.rascunho().map((dia) => ({
      diaSemana: dia.diaSemana,
      abreAs: this.paraApi(dia.abreAs),
      fechaAs: this.paraApi(dia.fechaAs),
      fechado: dia.fechado,
    }));

    this.servico.salvarHorarios(barbeariaId, dias, () => this.cancelar());
  }

  alternarFechado(diaSemana: number, fechado: boolean): void {
    this.rascunho.update((dias) =>
      dias.map((dia) => (dia.diaSemana === diaSemana ? { ...dia, fechado } : dia)),
    );
  }

  definirHorario(diaSemana: number, campo: 'abreAs' | 'fechaAs', valor: string): void {
    this.rascunho.update((dias) =>
      dias.map((dia) => (dia.diaSemana === diaSemana ? { ...dia, [campo]: valor || null } : dia)),
    );
  }

  horaTela(valor: string | null): string {
    return valor ? valor.slice(0, 5) : '';
  }

  private paraApi(valor: string | null): string | null {
    return valor ? `${valor.slice(0, 5)}:00` : null;
  }
}
