import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { DashboardLayout } from '../../components/dashboard-layout/dashboard-layout';
import { AuthService, JogadorSessao } from '../../services/auth.service';
import { JogadorService } from '../../services/jogador.service';
import { CarteiraService } from '../../services/carteira.service';
import { ConquistaService } from '../../services/conquista.service';
import { TrocarVida } from '../../components/trocar-vida/trocar-vida';

@Component({
  selector: 'app-perfil',
  standalone: true,
  imports: [CommonModule, RouterModule, DashboardLayout, TrocarVida],
  templateUrl: './perfil.html'
})
export class Perfil implements OnInit {
  private auth = inject(AuthService);
  private router = inject(Router);
  private jogadorService = inject(JogadorService);
  private carteiraService = inject(CarteiraService);
  private conquistaService = inject(ConquistaService);

  // Começa com o que já está na sessão e é atualizado com os dados do servidor
  jogador = signal<Partial<JogadorSessao>>(this.auth.getJogadorAtual() ?? {});
  moedas = signal<number | null>(null);
  totalConquistas = signal<number | null>(null);
  carregando = signal(true);
  erro = signal(false);

  nivel = computed(() => this.jogador().nivelAtual ?? 1);
  xp = computed(() => this.jogador().xpPlayer ?? 0);
  xpMeta = computed(() => this.nivel() * 100); // mesma regra usada no layout
  percentagem = computed(() => Math.min(Math.round((this.xp() / this.xpMeta()) * 100), 100));
  xpFalta = computed(() => Math.max(this.xpMeta() - this.xp(), 0));
  avatar = computed(() => 'https://api.dicebear.com/9.x/avataaars/svg?seed=' + encodeURIComponent(this.jogador().nomePlayer || 'User'));

  ngOnInit() { this.carregar(); }

  carregar() {
    const id = this.auth.getJogadorId();
    this.carregando.set(true);
    this.erro.set(false);

    forkJoin({
      jogador: this.jogadorService.buscarPorId(id).pipe(catchError(() => of(null))),
      saldo: this.carteiraService.buscarSaldo(id).pipe(catchError(() => of(null))),
      conquistas: this.conquistaService.getConquistas(id).pipe(catchError(() => of(null)))
    }).subscribe(({ jogador, saldo, conquistas }) => {
      if (jogador) {
        this.jogador.update(atual => ({ ...atual, ...jogador }));
        this.auth.atualizarSessao(jogador);
      } else {
        this.erro.set(true);
      }
      this.moedas.set(saldo);
      this.totalConquistas.set(Array.isArray(conquistas) ? conquistas.length : null);
      this.carregando.set(false);
    });
  }

  /** Chamado quando a troca de moedas por vida é confirmada pelo servidor. */
  aoComprarVida(e: { saldo: number | null; vidas: number | null }) {
    if (e.saldo !== null) this.moedas.set(e.saldo);
    if (e.vidas !== null) this.jogador.update(j => ({ ...j, vidasJogador: e.vidas! }));
  }

  sair() {
    this.auth.logout();
    this.router.navigate(['/login']);
  }
}
