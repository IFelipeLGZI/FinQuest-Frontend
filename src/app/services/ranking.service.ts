import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../environments/environment';

export interface RankingItem {
  posicao: number;
  id: number | null;
  nome: string;
  xp: number;
  nivel: number;
}

/**
 * ATENÇÃO: o backend atual não tinha rota de ranking no código do front.
 * Este caminho é uma SUPOSIÇÃO — ajuste aqui quando a rota real do Node existir.
 * A resposta é normalizada para aceitar nomes de campos comuns (nomePlayer/nome, xpPlayer/xp, nivelAtual/nivel).
 */
export const RANKING_ENDPOINT = '/jogadores/ranking';

@Injectable({ providedIn: 'root' })
export class RankingService {
  private http = inject(HttpClient);

  getRanking(): Observable<RankingItem[]> {
    return this.http.get<any[]>(`${environment.apiUrl}${RANKING_ENDPOINT}`).pipe(
      map(lista => {
        const base = Array.isArray(lista) ? lista : [];
        return base
          .map(j => ({
            id: j?.id ?? j?.jogadorId ?? null,
            nome: String(j?.nomePlayer ?? j?.nome ?? 'Jogador'),
            xp: Number(j?.xpPlayer ?? j?.xp ?? 0),
            nivel: Number(j?.nivelAtual ?? j?.nivel ?? 1)
          }))
          .sort((a, b) => b.xp - a.xp)
          .slice(0, 50)
          .map((j, i) => ({ ...j, posicao: i + 1 }));
      })
    );
  }
}
