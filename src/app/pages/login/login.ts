import { AfterViewInit, Component, ElementRef, NgZone, ViewChild, inject, signal } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../services/auth.service';
import { environment } from '../../../environments/environment';

// Biblioteca do Google carregada pelo <script> do index.html
declare const google: any;

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, CommonModule, RouterModule],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login implements AfterViewInit {
  private authService = inject(AuthService);
  private router = inject(Router);
  private fb = inject(FormBuilder);
  private zone = inject(NgZone);

  // Lugar da tela onde o Google desenha o botão dele
  @ViewChild('googleBtn') googleBtn?: ElementRef<HTMLDivElement>;
  googleAtivo = !!environment.googleClientId;

  loginForm: FormGroup = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    senha: ['', [Validators.required, Validators.minLength(4)]]
  });

  carregando = signal(false);
  erro = signal('');
  sucesso = signal('');

  onLogin() {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.carregando.set(true);
    this.erro.set('');

    const { email, senha } = this.loginForm.value;

    this.authService.login(email, senha).subscribe({
      next: () => {
        this.carregando.set(false);
        this.router.navigate(['/dashboard']);
      },
      error: (err) => {
        this.carregando.set(false);
        if (err.status === 401 || err.status === 403) {
          this.erro.set('E-mail ou palavra-passe incorretos.');
        } else if (err.status === 0) {
          this.erro.set('Não foi possível ligar ao servidor. Verifique se o backend está ativo.');
        } else {
          this.erro.set('Ocorreu um erro inesperado. Tente novamente.');
        }
      }
    });
  }

  // ── Login com o Google ──────────────────────────────────────────────
  ngAfterViewInit() {
    if (this.googleAtivo) this.desenharBotaoGoogle();
  }

  private desenharBotaoGoogle(tentativas = 0) {
    // O script do Google carrega "async": se ainda não chegou, tenta de novo em 300 ms (até ~6 s)
    if (typeof google === 'undefined' || !google.accounts?.id) {
      if (tentativas < 20) setTimeout(() => this.desenharBotaoGoogle(tentativas + 1), 300);
      return;
    }
    google.accounts.id.initialize({
      client_id: environment.googleClientId,
      // O Google chama isto fora do Angular: o zone.run faz a tela atualizar
      callback: (resp: { credential: string }) => this.zone.run(() => this.onGoogle(resp.credential))
    });
    google.accounts.id.renderButton(this.googleBtn!.nativeElement, {
      theme: 'filled_black', size: 'large', shape: 'pill', text: 'continue_with', locale: 'pt-BR', width: 320
    });
  }

  private onGoogle(credential: string) {
    this.carregando.set(true);
    this.erro.set('');
    this.authService.loginGoogle(credential).subscribe({
      next: () => {
        this.carregando.set(false);
        this.router.navigate(['/dashboard']);
      },
      error: (err) => {
        this.carregando.set(false);
        if (err.status === 0) {
          this.erro.set('Não foi possível ligar ao servidor. Verifique se o backend está ativo.');
        } else if (err.status === 503) {
          this.erro.set('O login com Google ainda não está configurado no servidor.');
        } else {
          this.erro.set('Não foi possível entrar com o Google. Tente novamente.');
        }
      }
    });
  }
}
