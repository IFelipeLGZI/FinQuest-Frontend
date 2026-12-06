import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DashboardLayout } from '../../components/dashboard-layout/dashboard-layout';
import { AuthService } from '../../services/auth.service';
import { RankingItem, RankingService, RANKING_ENDPOINT } from '../../services/ranking.service';

type Estado = 'carregando' | 'ok' | 'vazio' | 'demo';

@Component({
  selector: 'app-ranking',
  standalone: true,
  imports: [CommonModule, DashboardLayout],
  templateUrl: './ranking.html'
})
export class Ranking implements OnInit {
  private rankingService = inject(RankingService);
  private auth = inject(AuthService);

  readonly endpoint = RANKING_ENDPOINT;
  estado = signal<Estado>('carregando');
  itens = signal<RankingItem[]>([]);
  meuId = this.auth.getJogadorAtual()?.id ?? null;

  podio = computed(() => this.itens().slice(0, 3));
  restantes = computed(() => this.itens().slice(3));
  minhaPosicao = computed(() => this.itens().find(i => i.id === this.meuId) ?? null);

  ngOnInit() { this.carregar(); }

  carregar() {
    this.estado.set('carregando');
    this.rankingService.getRanking().subscribe({
      next: lista => {
        this.itens.set(lista);
        this.estado.set(lista.length ? 'ok' : 'vazio');
      },
      error: () => {
        // Rota de ranking ainda não existe no backend: mostra dados de demonstração, claramente sinalizados
        this.itens.set(this.demo());
        this.estado.set('demo');
      }
    });
  }

  eu(item: RankingItem) { return item.id !== null && item.id === this.meuId; }
  avatar(nome: string) { return 'https://api.dicebear.com/9.x/avataaars/svg?seed=' + encodeURIComponent(nome); }
  medalha(pos: number) { return pos === 1 ? '🥇' : pos === 2 ? '🥈' : '🥉'; }

  private demo(): RankingItem[] {
    const sessao = this.auth.getJogadorAtual();
    const base = [
      { nome: 'Ana Souza', xp: 1240, nivel: 9 }, { nome: 'Bruno Lima', xp: 980, nivel: 8 },
      { nome: 'Carla Dias', xp: 760, nivel: 6 }, { nome: 'Diego Alves', xp: 540, nivel: 5 },
      { nome: 'Elisa Rocha', xp: 410, nivel: 4 }, { nome: 'Fábio Nunes', xp: 250, nivel: 3 },
      { nome: 'Gabi Torres', xp: 120, nivel: 2 }
    ].map((j, i) => ({ ...j, id: -(i + 1) as number | null }));
    if (sessao) base.push({ nome: sessao.nomePlayer, xp: sessao.xpPlayer ?? 0, nivel: sessao.nivelAtual ?? 1, id: sessao.id });
    return base.sort((a, b) => b.xp - a.xp).map((j, i) => ({ ...j, posicao: i + 1 }));
  }
}
