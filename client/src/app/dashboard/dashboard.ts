import { ChangeDetectionStrategy, Component, computed, inject, OnInit } from '@angular/core';

import { BarbeariaService } from '../barbearia/barbearia.service';
import { EmptyState } from '../shared/ui/empty-state/empty-state';
import { Table } from '../shared/ui/table/table';
import { DashboardService } from './dashboard.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EmptyState, Table],
  selector: 'app-dashboard',
  templateUrl: './dashboard.html',
})
export class Dashboard implements OnInit {
  private readonly servico = inject(DashboardService);
  private readonly barbearias = inject(BarbeariaService);

  readonly resumo = this.servico.resumo;
  readonly carregando = this.servico.carregando;
  readonly erro = this.servico.erro;
  readonly barbearia = this.barbearias.barbearia;
  readonly fuso = computed(() => this.barbearias.barbearia()?.fusoHorarioId);

  saudacao(): string {
    const hora = new Date().getHours();
    if (hora < 12) return 'Bom dia';
    if (hora < 18) return 'Boa tarde';
    return 'Boa noite';
  }

  dataAtual(): string {
    return new Intl.DateTimeFormat('pt-BR', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      timeZone: this.fuso() || undefined,
    })
      .format(new Date())
      .replace(/^./, (letra) => letra.toUpperCase());
  }

  ngOnInit(): void {
    const barbeariaId = this.barbearias.barbeariaId();
    if (!barbeariaId) return;

    if (!this.barbearias.barbearia()) this.barbearias.obter?.(barbeariaId);
    this.servico.carregar(barbeariaId);
  }

  formatarData(instant: string): string {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: this.fuso() || undefined,
    }).format(new Date(instant));
  }

  formatarValor(valor: number): string {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor);
  }

  rotuloSituacao(situacao: string): string {
    const rotulos: Record<string, string> = {
      Confirmado: 'Confirmado',
      EmAndamento: 'Em andamento',
      Concluido: 'Concluído',
      Cancelado: 'Cancelado',
      NaoCompareceu: 'Não compareceu',
    };
    return rotulos[situacao] ?? situacao;
  }
}
