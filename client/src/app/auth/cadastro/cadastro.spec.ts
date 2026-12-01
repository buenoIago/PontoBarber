import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { violacoesCriticas } from '../../../testing/axe';
import { interceptorErro } from '../../core/http/interceptor-erro';
import { Cadastro } from './cadastro';

@Component({
  imports: [Cadastro],
  template: `
    <app-cadastro [perfil]="perfil()" (voltar)="voltar.set(true)" (entrar)="entrar.set(true)" />
  `,
})
class Host {
  readonly perfil = signal<'cliente' | 'profissional'>('cliente');
  readonly voltar = signal(false);
  readonly entrar = signal(false);
}

describe('Cadastro', () => {
  let fixture: ComponentFixture<Host>;
  let http: HttpTestingController;

  async function criar(): Promise<HTMLElement> {
    await TestBed.configureTestingModule({
      imports: [Host],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(withInterceptors([interceptorErro])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Host);
    http = TestBed.inject(HttpTestingController);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  async function preencher(elemento: HTMLElement, profissional = false): Promise<void> {
    const valores: Record<string, string> = {
      nome: 'Nome Teste',
      email: 'novo@exemplo.com',
      telefone: '11999999999',
    };
    if (profissional) {
      valores['senha'] = 'Senha123';
      valores['confirmarSenha'] = 'Senha123';
    }

    for (const [id, valor] of Object.entries(valores)) {
      const campo = elemento.querySelector<HTMLInputElement>(`input#${id}`)!;
      campo.value = valor;
      campo.dispatchEvent(new Event('input', { bubbles: true }));
      fixture.detectChanges();
    }
    await fixture.whenStable();
  }

  it('should register a customer and redirect to entrar after success', async () => {
    const elemento = await criar();
    expect(elemento.querySelector('input#senha')).toBeNull();
    expect(elemento.querySelector('input#confirmarSenha')).toBeNull();
    await preencher(elemento);

    elemento.querySelector<HTMLFormElement>('form')?.dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    const requisicao = http.expectOne('/api/v1/auth/cadastro/cliente');
    expect(requisicao.request.method).toBe('POST');
    expect(requisicao.request.body).toEqual({
      nomeCompleto: 'Nome Teste',
      email: 'novo@exemplo.com',
      telefone: '11999999999',
    });
    expect(fixture.componentInstance.entrar()).toBe(false);
    requisicao.flush(null, { status: 201, statusText: 'Created' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.entrar()).toBe(true);
    http.verify();
  });

  it('should show validation errors and not call API when required fields are missing', async () => {
    const elemento = await criar();
    elemento.querySelector<HTMLFormElement>('form')?.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();

    http.expectNone('/api/v1/auth/cadastro/cliente');
    expect(elemento.textContent).toContain('Informe seu nome completo.');
    expect(elemento.textContent).toContain('Informe seu e-mail.');
    expect(elemento.textContent).toContain('Informe seu telefone.');
    http.verify();
  });

  it('should validate email format before sending', async () => {
    const elemento = await criar();
    await preencher(elemento);
    const email = elemento.querySelector<HTMLInputElement>('input#email')!;
    email.value = 'invalido';
    email.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    elemento.querySelector<HTMLFormElement>('form')?.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();

    http.expectNone('/api/v1/auth/cadastro/cliente');
    expect(elemento.textContent).toContain('Informe um e-mail válido.');
    http.verify();
  });

  it.each(['a@', '@exemplo.com', 'a@@exemplo.com', 'a@exemplo'])(
    'should reject invalid email %s before sending',
    async (emailInvalido) => {
      const elemento = await criar();
      await preencher(elemento);
      const email = elemento.querySelector<HTMLInputElement>('input#email')!;
      email.value = emailInvalido;
      email.dispatchEvent(new Event('input', { bubbles: true }));
      fixture.detectChanges();

      elemento.querySelector<HTMLFormElement>('form')?.dispatchEvent(new Event('submit'));
      await fixture.whenStable();
      fixture.detectChanges();

      http.expectNone('/api/v1/auth/cadastro/cliente');
      expect(elemento.textContent).toContain('Informe um e-mail válido.');
      http.verify();
    },
  );

  it.each([
    ['1133334444', '1133334444'],
    ['11999999999', '11999999999'],
  ])('should normalize the valid phone %s before sending', async (entrada, enviado) => {
    const elemento = await criar();
    await preencher(elemento);
    const telefone = elemento.querySelector<HTMLInputElement>('input#telefone')!;
    telefone.value = entrada;
    telefone.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    elemento.querySelector<HTMLFormElement>('form')?.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    const requisicao = http.expectOne('/api/v1/auth/cadastro/cliente');
    expect(requisicao.request.body.telefone).toBe(enviado);
    requisicao.flush(null, { status: 201, statusText: 'Created' });
    http.verify();
  });

  it.each(['119999999', '10999999999'])(
    'should reject the incomplete or invalid phone %s before sending',
    async (telefoneInvalido) => {
      const elemento = await criar();
      await preencher(elemento);
      const telefone = elemento.querySelector<HTMLInputElement>('input#telefone')!;
      telefone.value = telefoneInvalido;
      telefone.dispatchEvent(new Event('input', { bubbles: true }));
      fixture.detectChanges();

      elemento.querySelector<HTMLFormElement>('form')?.dispatchEvent(new Event('submit'));
      await fixture.whenStable();
      fixture.detectChanges();

      http.expectNone('/api/v1/auth/cadastro/cliente');
      expect(elemento.textContent).toContain(
        'Informe um telefone válido com DDD (10 ou 11 dígitos).',
      );
      http.verify();
    },
  );

  it('should limit the phone input to 11 digits', async () => {
    const elemento = await criar();
    await preencher(elemento);
    const telefone = elemento.querySelector<HTMLInputElement>('input#telefone')!;
    telefone.value = '1199999999999';
    telefone.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();

    elemento.querySelector<HTMLFormElement>('form')?.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    const requisicao = http.expectOne('/api/v1/auth/cadastro/cliente');
    expect(requisicao.request.body.telefone).toHaveLength(11);
    requisicao.flush(null, { status: 201, statusText: 'Created' });
    http.verify();
  });

  it.each([
    ['email', 'identity.email_duplicate', 'Este e-mail já está cadastrado.'],
    ['telefone', 'identity.phone_duplicate', 'Este telefone já está cadastrado.'],
  ])('should show a clear error for duplicate %s', async (campo, codigo, mensagem) => {
    const elemento = await criar();
    await preencher(elemento);

    elemento.querySelector<HTMLFormElement>('form')?.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    const requisicao = http.expectOne('/api/v1/auth/cadastro/cliente');
    requisicao.flush(
      { status: 409, code: codigo, detail: mensagem, title: 'Conflito' },
      { status: 409, statusText: 'Conflict' },
    );
    await fixture.whenStable();
    fixture.detectChanges();

    expect(elemento.textContent).toContain(mensagem);
    expect(fixture.componentInstance.entrar()).toBe(false);
    expect(elemento.querySelector<HTMLInputElement>('input#nome')?.value).toBe('Nome Teste');
    expect(
      campo === 'email'
        ? elemento.querySelector<HTMLInputElement>('input#email')?.value
        : elemento.querySelector<HTMLInputElement>('input#telefone')?.value,
    ).toBeTruthy();
    http.verify();
  });

  it('should keep fields and stay on cadastro when API fails', async () => {
    const elemento = await criar();
    await preencher(elemento);

    elemento.querySelector<HTMLFormElement>('form')?.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    const requisicao = http.expectOne('/api/v1/auth/cadastro/cliente');
    requisicao.flush(
      { detail: 'E-mail já cadastrado.' },
      { status: 400, statusText: 'Bad Request' },
    );
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.entrar()).toBe(false);
    expect(elemento.querySelector<HTMLInputElement>('input#nome')?.value).toBe('Nome Teste');
    expect(elemento.querySelector<HTMLInputElement>('input#email')?.value).toBe('novo@exemplo.com');
    expect(elemento.querySelector<HTMLInputElement>('input#telefone')?.value).toBe(
      '(11) 99999-9999',
    );
    http.verify();
  });

  it('should keep password fields for professionals', async () => {
    const elemento = await criar();
    fixture.componentInstance.perfil.set('profissional');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(elemento.querySelector('input#senha')).not.toBeNull();
    expect(elemento.querySelector('input#confirmarSenha')).not.toBeNull();
    await preencher(elemento, true);

    elemento.querySelector<HTMLFormElement>('form')?.dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    const requisicao = http.expectOne('/api/v1/auth/cadastro/profissional');
    expect(requisicao.request.body).toEqual({
      nomeCompleto: 'Nome Teste',
      email: 'novo@exemplo.com',
      telefone: '11999999999',
      senha: 'Senha123',
      confirmarSenha: 'Senha123',
    });
    expect(fixture.componentInstance.entrar()).toBe(false);
    requisicao.flush(null, { status: 201, statusText: 'Created' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.componentInstance.entrar()).toBe(true);
    http.verify();
  });

  it('should emit voltar when requested', async () => {
    const elemento = await criar();
    const botaoVoltar = [...elemento.querySelectorAll<HTMLButtonElement>('button.btn-link')].find(
      (botao) => botao.textContent?.trim() === 'Voltar',
    );
    botaoVoltar?.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.voltar()).toBe(true);
  });

  it('should not have critical axe violations when rendered', async () => {
    expect(await violacoesCriticas(await criar())).toEqual([]);
  });
});
