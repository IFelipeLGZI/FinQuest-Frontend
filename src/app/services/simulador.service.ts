import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../environments/environment';

export type TipoAtivo = 'ACAO' | 'FII' | 'RENDA_FIXA';

export interface Ativo {
  ticker: string;
  nome: string;
  tipo: TipoAtivo;
  preco: number;              // preço em MOEDAS do jogo (conversão feita pelo backend)
  variacaoDia: number | null; // % do dia
}

export interface Posicao {
  ticker: string;
  nome: string;
  tipo: TipoAtivo;
  quantidade: number;
  precoMedio: number;
  precoAtual: number;
}

/**
 * ATENÇÃO: rotas combinadas com o backend do simulador — confirme/ajuste aqui.
 * As cotações reais devem ser buscadas pelo BACKEND (a chave da API de cotações
 * não pode ficar no front). Compra/venda usa as MESMAS moedas da loja de vidas:
 * o servidor debita/credita a carteira (/carteiras) e valida o saldo.
 */
export const SIMULADOR_API = {
  ativos:   '/ativos',
  carteira: (id: number) => `/simulador/${id}/carteira`,
  comprar:  (id: number) => `/simulador/${id}/comprar`,
  vender:   (id: number) => `/simulador/${id}/vender`,
};

function tipo(v: any): TipoAtivo {
  const t = String(v ?? '').toUpperCase().replace(/[\s-]/g, '_');
  return t === 'FII' ? 'FII' : (t === 'RENDA_FIXA' || t === 'RF') ? 'RENDA_FIXA' : 'ACAO';
}

@Injectable({ providedIn: 'root' })
export class SimuladorService {
  private http = inject(HttpClient);
  private api = environment.apiUrl;

  /** Lista de ativos com a cotação atual. Aceita nomes de campos comuns. */
  listarAtivos(): Observable<Ativo[]> {
    return this.http.get<any[]>(`${this.api}${SIMULADOR_API.ativos}`).pipe(
      map(lista => (Array.isArray(lista) ? lista : []).map(a => ({
        ticker: String(a?.ticker ?? a?.codigo ?? a?.symbol ?? '').toUpperCase(),
        nome: String(a?.nome ?? a?.name ?? a?.ticker ?? ''),
        tipo: tipo(a?.tipo ?? a?.type),
        preco: Number(a?.preco ?? a?.precoAtual ?? a?.price ?? 0),
        variacaoDia: a?.variacaoDia ?? a?.variacao ?? a?.change ?? null
      })).filter(a => a.ticker && a.preco > 0))
    );
  }

  /** Posições do jogador (o saldo de moedas vem do CarteiraService). */
  posicoes(jogadorId: number): Observable<Posicao[]> {
    return this.http.get<any>(`${this.api}${SIMULADOR_API.carteira(jogadorId)}`).pipe(
      map(r => {
        const lista = Array.isArray(r) ? r : (r?.posicoes ?? r?.ativos ?? []);
        return (lista as any[]).map(p => ({
          ticker: String(p?.ticker ?? p?.codigo ?? '').toUpperCase(),
          nome: String(p?.nome ?? p?.ticker ?? ''),
          tipo: tipo(p?.tipo),
          quantidade: Number(p?.quantidade ?? 0),
          precoMedio: Number(p?.precoMedio ?? 0),
          precoAtual: Number(p?.precoAtual ?? p?.preco ?? 0)
        })).filter(p => p.quantidade > 0);
      })
    );
  }

  comprar(jogadorId: number, ticker: string, quantidade: number): Observable<void> {
    return this.http.post(`${this.api}${SIMULADOR_API.comprar(jogadorId)}`, { ticker, quantidade }).pipe(map(() => void 0));
  }

  vender(jogadorId: number, ticker: string, quantidade: number): Observable<void> {
    return this.http.post(`${this.api}${SIMULADOR_API.vender(jogadorId)}`, { ticker, quantidade }).pipe(map(() => void 0));
  }
}
