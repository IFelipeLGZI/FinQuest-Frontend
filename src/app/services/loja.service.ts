import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, forkJoin, of } from 'rxjs';
import { catchError, map, switchMap, tap } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { AuthService, JogadorSessao } from './auth.service';
import { CarteiraService } from './carteira.service';
import { JogadorService } from './jogador.service';

/** Preço exibido na tela. O servidor deve validar o preço real (o front só mostra). */
export const CUSTO_VIDA = 50;

/** Limite de vidas exibido na loja (o servidor também deve validar). */
export const MAX_VIDAS = 5;

/**
 * ATENÇÃO: confirme esta rota com o backend.
 * Espera-se que o servidor: (1) verifique o saldo, (2) debite CUSTO_VIDA moedas
 * e (3) some 1 vida ao jogador, tudo numa única transação.
 * O front NÃO altera saldo/vidas localmente: depois da compra ele relê os dados do servidor.
 */
export function comprarVidaPath(jogadorId: number): string {
  return `/jogadores/${jogadorId}/vidas/comprar`;
}

/** Estado confirmado pelo servidor depois de uma compra. */
export interface ResultadoCompra {
  saldo: number | null;
  jogador: JogadorSessao | null;
}

@Injectable({ providedIn: 'root' })
export class LojaService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private carteira = inject(CarteiraService);
  private jogadores = inject(JogadorService);

  /** Só a chamada de compra (sem atualizar telas). */
  comprarVida(jogadorId: number): Observable<void> {
    return this.http.post<unknown>(`${environment.apiUrl}${comprarVidaPath(jogadorId)}`, {}).pipe(map(() => void 0));
  }

  /**
   * Compra 1 vida e depois relê saldo e jogador do servidor (fonte da verdade),
   * avisando o layout (moedas no header e vidas no popup) e a sessão.
   */
  trocarMoedasPorVida(): Observable<ResultadoCompra> {
    const id = this.auth.getJogadorId();
    return this.comprarVida(id).pipe(
      switchMap(() => forkJoin({
        saldo: this.carteira.buscarSaldo(id).pipe(catchError(() => of(null))),
        jogador: this.jogadores.buscarPorId(id).pipe(catchError(() => of(null)))
      })),
      tap(({ saldo, jogador }) => {
        if (saldo !== null) this.jogadores.notificarMoedas(saldo);
        if (jogador) this.auth.atualizarSessao(jogador);
      })
    );
  }

  /** Mensagem amigável para os erros mais comuns da compra. */
  mensagemErro(e: any): string {
    const s = e?.status;
    if (s === 400 || s === 402 || s === 409) return 'Moedas insuficientes ou limite de vidas atingido.';
    if (s === 404) return 'A troca de vidas ainda não está disponível no servidor.';
    if (s === 0)   return 'Sem conexão com o servidor. Tente novamente.';
    return 'Não foi possível trocar as moedas. Tente novamente.';
  }
}
