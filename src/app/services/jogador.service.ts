import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, BehaviorSubject, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { JogadorSessao } from './auth.service';

@Injectable({
  providedIn: 'root'
})
export class JogadorService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/jogadores`;

  private _jogador$ = new BehaviorSubject<Partial<JogadorSessao> | null>(null);
  readonly jogador$ = this._jogador$.asObservable();

  // Saldo de moedas compartilhado (layout e telas se mantêm sincronizados)
  private _moedas$ = new BehaviorSubject<number | null>(null);
  readonly moedas$ = this._moedas$.asObservable();

  buscarPorId(id: number): Observable<JogadorSessao> {
    return this.http.get<JogadorSessao>(`${this.apiUrl}/${id}`).pipe(
      tap(data => this._jogador$.next(data))
    );
  }

  darXp(jogadorId: number, quantidade: number): Observable<JogadorSessao> {
    return this.http.patch<JogadorSessao>(
      `${this.apiUrl}/${jogadorId}/xp?quantidade=${quantidade}`, {}
    ).pipe(
      tap(data => this._jogador$.next(data))
    );
  }

  /**
   * Soma (positivo) ou tira (negativo) vidas da conta do jogador.
   * ATENÇÃO: rota no mesmo formato da de XP — confirme com o backend.
   * O servidor deve manter as vidas entre 0 e o máximo e devolver o jogador atualizado.
   */
  alterarVidas(jogadorId: number, quantidade: number): Observable<JogadorSessao> {
    return this.http.patch<JogadorSessao>(
      `${this.apiUrl}/${jogadorId}/vidas?quantidade=${quantidade}`, {}
    ).pipe(
      tap(data => this._jogador$.next(data))
    );
  }

  /** Apaga a conta e todo o progresso do jogador (não tem volta). */
  excluirConta(jogadorId: number): Observable<unknown> {
    return this.http.delete(`${this.apiUrl}/${jogadorId}`);
  }

  notificarAtualizacao(dados: Partial<JogadorSessao>): void {
    this._jogador$.next(dados);
  }

  notificarMoedas(saldo: number): void {
    this._moedas$.next(saldo);
  }
}
