import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { AuthService } from '../auth.service';
import { violacoesCriticas } from '../../../testing/axe';
import { VerificacaoOtp } from './verificacao-otp';

@Component({
  imports: [VerificacaoOtp],
  template: `<app-verificacao-otp (voltar)="voltar.set(true)" />`,
})
class Host {
  readonly voltar = signal(false);
}

describe('VerificacaoOtp', () => {
  let fixture: ComponentFixture<Host>;
  let http: HttpTestingController;
  let auth: AuthService;

  async function criar(): Promise<HTMLElement> {
    await TestBed.configureTestingModule({
      imports: [Host],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Host);
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    auth.solicitarCodigo('cliente@exemplo.com');
    http.expectOne('/api/v1/auth/otp/solicitar').flush(null, {
      status: 202,
      statusText: 'Accepted',
    });
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('should show the destination e-mail and accept only six digits', async () => {
    const elemento = await criar();
    expect(elemento.textContent).toContain('cliente@exemplo.com');

    const campos = [...elemento.querySelectorAll<HTMLInputElement>('input.pb-otp-digito')];
    expect(campos).toHaveLength(6);

    campos[0].value = '12a3456789';
    campos[0].dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(campos.map((campo) => campo.value).join('')).toBe('123456');
  });

  it('should verify the typed code and load the account', async () => {
    const elemento = await criar();
    const campos = [...elemento.querySelectorAll<HTMLInputElement>('input.pb-otp-digito')];
    campos.forEach((campo, indice) => {
      campo.value = String(indice + 1);
      campo.dispatchEvent(new Event('input', { bubbles: true }));
    });
    fixture.detectChanges();

    elemento.querySelector<HTMLFormElement>('form')?.dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    const verificacao = http.expectOne('/api/v1/auth/otp/verificar');
    expect(verificacao.request.body).toEqual({ email: 'cliente@exemplo.com', codigo: '123456' });
    verificacao.flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne('/api/v1/auth/me').flush({
      id: '1',
      nomeCompleto: 'Cliente',
      email: 'cliente@exemplo.com',
      telefone: null,
      tipo: 'Customer',
    });
    expect(auth.emailOtp()).toBeNull();
    http.verify();
  });

  it('should request another code on resend', async () => {
    const elemento = await criar();
    const botoes = [...elemento.querySelectorAll<HTMLButtonElement>('app-button button')];
    botoes.find((botao) => botao.textContent?.trim() === 'Reenviar código')!.click();
    await fixture.whenStable();

    const reenvio = http.expectOne('/api/v1/auth/otp/solicitar');
    expect(reenvio.request.body).toEqual({ email: 'cliente@exemplo.com' });
    reenvio.flush(null, { status: 202, statusText: 'Accepted' });
    http.verify();
  });

  it('should clear the OTP step and emit voltar on cancel', async () => {
    const elemento = await criar();
    elemento.querySelector<HTMLButtonElement>('button.btn-link')?.click();
    await fixture.whenStable();

    expect(auth.emailOtp()).toBeNull();
    expect(fixture.componentInstance.voltar()).toBe(true);
  });

  it('should distribute a pasted six-digit code across the fields', async () => {
    const elemento = await criar();
    const campos = [...elemento.querySelectorAll<HTMLInputElement>('input.pb-otp-digito')];
    const evento = new Event('paste', { bubbles: true, cancelable: true }) as Event & {
      clipboardData: { getData: (tipo: string) => string };
    };
    Object.defineProperty(evento, 'clipboardData', { value: { getData: () => '12 34-56' } });

    campos[0].dispatchEvent(evento);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(evento.defaultPrevented).toBe(true);
    expect(campos.map((campo) => campo.value).join('')).toBe('123456');
  });

  it('should keep keyboard navigation and backspace between fields', async () => {
    const elemento = await criar();
    const campos = [...elemento.querySelectorAll<HTMLInputElement>('input.pb-otp-digito')];

    campos[0].focus();
    campos[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(document.activeElement).toBe(campos[1]);

    campos[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(document.activeElement).toBe(campos[0]);

    campos[1].value = '7';
    campos[1].dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();

    campos[2].dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(campos[1].value).toBe('');
    expect(document.activeElement).toBe(campos[1]);
  });

  it('should not have critical axe violations when rendered', async () => {
    expect(await violacoesCriticas(await criar())).toEqual([]);
  });
});
