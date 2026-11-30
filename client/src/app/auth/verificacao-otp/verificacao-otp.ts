import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';

import { Button } from '../../shared/ui/button/button';
import { AuthService } from '../auth.service';

const QUANTIDADE_DIGITOS = 6;

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button],
  selector: 'app-verificacao-otp',
  templateUrl: './verificacao-otp.html',
})
export class VerificacaoOtp {
  private readonly auth = inject(AuthService);

  readonly voltar = output<void>();

  readonly email = this.auth.emailOtp;
  readonly carregando = this.auth.carregando;
  readonly sucesso = this.auth.sucesso;

  private readonly digitosState = signal<string[]>(
    Array.from({ length: QUANTIDADE_DIGITOS }, () => ''),
  );

  readonly digitos = this.digitosState.asReadonly();
  readonly codigo = computed(() => this.digitosState().join(''));

  alterarDigito(indice: number, evento: Event): void {
    const entrada = (evento.target as HTMLInputElement).value.replace(/\D/g, '');
    const proximos = [...this.digitosState()];
    if (entrada.length === 0) {
      proximos[indice] = '';
    } else {
      entrada
        .slice(0, QUANTIDADE_DIGITOS - indice)
        .split('')
        .forEach((digito, deslocamento) => {
          proximos[indice + deslocamento] = digito;
        });
    }
    this.digitosState.set(proximos);
    this.focar(indice + Math.max(entrada.length, 1));
  }

  colar(evento: ClipboardEvent): void {
    const digitos = (evento.clipboardData?.getData('text') ?? '')
      .replace(/\D/g, '')
      .slice(0, QUANTIDADE_DIGITOS);
    if (!digitos) return;
    evento.preventDefault();
    this.digitosState.set(
      Array.from({ length: QUANTIDADE_DIGITOS }, (_, indice) => digitos[indice] ?? ''),
    );
    this.focar(digitos.length);
  }

  navegar(indice: number, evento: KeyboardEvent): void {
    if (evento.key === 'ArrowLeft' && indice > 0) {
      evento.preventDefault();
      this.focar(indice - 1);
      return;
    }
    if (evento.key === 'ArrowRight' && indice < QUANTIDADE_DIGITOS - 1) {
      evento.preventDefault();
      this.focar(indice + 1);
      return;
    }
    if (evento.key === 'Backspace' && !this.digitosState()[indice] && indice > 0) {
      evento.preventDefault();
      const proximos = [...this.digitosState()];
      proximos[indice - 1] = '';
      this.digitosState.set(proximos);
      this.focar(indice - 1);
    }
  }

  verificar(): void {
    const email = this.email();
    if (!email) return;
    this.auth.verificarCodigo({ email, codigo: this.codigo() });
  }

  reenviar(): void {
    const email = this.email();
    if (!email) return;
    this.digitosState.set(Array.from({ length: QUANTIDADE_DIGITOS }, () => ''));
    this.auth.solicitarCodigo(email);
  }

  cancelar(): void {
    this.auth.cancelarOtp();
    this.voltar.emit();
  }

  private focar(indice: number): void {
    const alvo = Math.min(Math.max(indice, 0), QUANTIDADE_DIGITOS - 1);
    document.querySelectorAll<HTMLInputElement>('input.pb-otp-digito')[alvo]?.focus();
  }
}
