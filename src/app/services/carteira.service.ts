import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../environments/environment';

/**
 * Único ponto de acesso à carteira (moedas).
 * Quando as rotas do Node entrarem, só este arquivo precisa mudar.
 */
@Injectable({ providedIn: 'root' })
export class CarteiraService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/carteiras`;

  /** Saldo atual de moedas do jogador. */
  buscarSaldo(jogadorId: number): Observable<number> {
    return this.http.get<any>(`${this.apiUrl}/${jogadorId}`).pipe(
      map(c => Number(c?.creditosTotais ?? 0))
    );
  }

  /** Credita moedas. Devolve o novo saldo, ou null se o backend não o informar. */
  adicionar(jogadorId: number, valor: number): Observable<number | null> {
    return this.http.put<any>(`${this.apiUrl}/adicionar/${jogadorId}?valor=${valor}`, {}).pipe(
      map(c => (c?.creditosTotais !== undefined && c?.creditosTotais !== null) ? Number(c.creditosTotais) : null)
    );
  }
}
