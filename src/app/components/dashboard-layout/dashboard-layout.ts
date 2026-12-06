import { Component, Input, OnInit, OnDestroy, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { Subscription } from 'rxjs';
import { AuthService, JogadorSessao } from '../../services/auth.service';
import { JogadorService } from '../../services/jogador.service';
import { CarteiraService } from '../../services/carteira.service';

@Component({
  selector: 'app-dashboard-layout',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './dashboard-layout.html',
  styleUrl: './dashboard-layout.css',
})
export class DashboardLayout implements OnInit, OnDestroy {
  @Input() title = 'Dashboard';
  @Input() subtitle = '';

  private authService   = inject(AuthService);
  private jogadorService = inject(JogadorService);
  private carteiraService = inject(CarteiraService);
  private sub = new Subscription();

  jogador: Partial<JogadorSessao> = { nomePlayer: '', nivelAtual: 1, xpPlayer: 0 };
  moedas          = signal(0);
  sidebarAberta   = signal(false);
  perfilAberto    = signal(false);

  get xpParaProximoNivel(): number { return (this.jogador.nivelAtual ?? 1) * 100; }
  get xpPercentagem(): number {
    return Math.min(Math.round(((this.jogador.xpPlayer ?? 0) / this.xpParaProximoNivel) * 100), 100);
  }

  ngOnInit() {
    const sessao = this.authService.getJogadorAtual();
    if (sessao) this.jogador = { ...sessao };

    const id = this.authService.getJogadorId();

    this.sub.add(
      this.jogadorService.buscarPorId(id).subscribe({
        next: d => { if (d) { this.jogador = { ...this.jogador, ...d }; this.authService.atualizarSessao(d); } }
      })
    );

    this.sub.add(
      this.jogadorService.jogador$.subscribe({
        next: d => { if (d) this.jogador = { ...this.jogador, ...d }; }
      })
    );

    // Busca saldo da carteira
    this.sub.add(
      this.carteiraService.buscarSaldo(id).subscribe({
        next: saldo => this.moedas.set(saldo),
        error: () => {}
      })
    );

    // Atualiza o saldo quando uma tela (ex.: fim de lição) credita moedas
    this.sub.add(
      this.jogadorService.moedas$.subscribe(v => { if (v !== null) this.moedas.set(v); })
    );
  }

  ngOnDestroy() { this.sub.unsubscribe(); }

  logout() { this.authService.logout(); window.location.href = '/login'; }

  // ── Excluir conta ─────────────────────────────────────────────
  // Pede pra digitar EXCLUIR, porque não tem volta: o backend apaga a conta e todo o progresso.
  excluindoConta   = signal(false);
  textoConfirmacao = signal('');
  erroExclusao     = signal('');
  apagando         = signal(false);

  abrirExclusao()  { this.textoConfirmacao.set(''); this.erroExclusao.set(''); this.excluindoConta.set(true); this.fecharPerfil(); }
  fecharExclusao() { if (!this.apagando()) this.excluindoConta.set(false); }

  confirmarExclusao() {
    if (this.textoConfirmacao().trim().toUpperCase() !== 'EXCLUIR') return;
    this.apagando.set(true);
    this.jogadorService.excluirConta(this.authService.getJogadorId()).subscribe({
      next: () => { this.authService.logout(); window.location.href = '/login'; },
      error: () => { this.apagando.set(false); this.erroExclusao.set('Não foi possível excluir a conta agora. Tente de novo.'); }
    });
  }

  toggleSidebar()  { this.sidebarAberta.update(v => !v); }
  fecharSidebar()  { this.sidebarAberta.set(false); }
  togglePerfil()   { this.perfilAberto.update(v => !v); }
  fecharPerfil()   { this.perfilAberto.set(false); }
}
