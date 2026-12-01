import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';

import { Button } from '../../shared/ui/button/button';
import { FormField } from '../../shared/ui/form-field/form-field';
import type { RegistroCliente, RegistroProfissional } from '../auth.models';
import { AuthService } from '../auth.service';
import type { TipoPerfil } from '../escolha-perfil/escolha-perfil';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, FormField],
  selector: 'app-cadastro',
  templateUrl: './cadastro.html',
})
export class Cadastro {
  private readonly auth = inject(AuthService);

  readonly perfil = input.required<TipoPerfil>();
  readonly voltar = output<void>();
  readonly entrar = output<void>();

  readonly nomeCompleto = signal('');
  readonly email = signal('');
  readonly telefone = signal('');
  readonly senha = signal('');
  readonly confirmarSenha = signal('');

  readonly erroNome = signal<string | undefined>(undefined);
  readonly erroEmail = signal<string | undefined>(undefined);
  readonly erroTelefone = signal<string | undefined>(undefined);

  readonly eProfissional = () => this.perfil() === 'profissional';

  readonly carregando = this.auth.carregando;
  readonly sucesso = this.auth.sucesso;

  enviar(): void {
    if (this.carregando()) return;

    this.limparErrosCampos();
    if (!this.validar()) return;

    if (this.eProfissional()) {
      const dados: RegistroProfissional = {
        nomeCompleto: this.nomeCompleto().trim(),
        email: this.email().trim(),
        telefone: this.telefone().trim(),
        senha: this.senha(),
        confirmarSenha: this.confirmarSenha(),
      };
      this.auth.cadastrarProfissional(dados);
      return;
    }

    const dados: RegistroCliente = {
      nomeCompleto: this.nomeCompleto().trim(),
      email: this.email().trim(),
      telefone: this.telefone().trim(),
    };
    this.auth.cadastrarCliente(dados, () => this.entrar.emit());
  }

  private validar(): boolean {
    let valido = true;
    const nome = this.nomeCompleto().trim();
    const email = this.email().trim();
    const telefone = this.telefone().trim();

    if (!nome) {
      this.erroNome.set('Informe seu nome completo.');
      valido = false;
    }
    if (!email) {
      this.erroEmail.set('Informe seu e-mail.');
      valido = false;
    } else if (!email.includes('@')) {
      this.erroEmail.set('Informe um e-mail válido.');
      valido = false;
    }
    if (!telefone) {
      this.erroTelefone.set('Informe seu telefone.');
      valido = false;
    }

    return valido;
  }

  private limparErrosCampos(): void {
    this.erroNome.set(undefined);
    this.erroEmail.set(undefined);
    this.erroTelefone.set(undefined);
  }
}
