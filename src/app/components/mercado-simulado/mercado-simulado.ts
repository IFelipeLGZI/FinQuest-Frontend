import { Component, OnInit, DestroyRef, ElementRef, effect, inject, signal, computed, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { AuthService } from '../../services/auth.service';
import { CarteiraService } from '../../services/carteira.service';
import { JogadorService } from '../../services/jogador.service';
import { CUSTO_VIDA } from '../../services/loja.service';
import { Ativo, Posicao, SimuladorService, TipoAtivo } from '../../services/simulador.service';

type Modo = 'carregando' | 'api' | 'demo';
type Filtro = 'TODOS' | TipoAtivo;

interface Ordem { ativo: Ativo; lado: 'compra' | 'venda'; quantidade: number; }

/** Atualiza as cotações a cada minuto (o backend deve guardar as cotações em cache). */
const INTERVALO_COTACOES_MS = 60_000;

@Component({
  selector: 'app-mercado-simulado',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './mercado-simulado.html'
})
export class MercadoSimulado implements OnInit {
  private auth = inject(AuthService);
  private carteira = inject(CarteiraService);
  private jogadores = inject(JogadorService);
  private simulador = inject(SimuladorService);

  readonly custoVida = CUSTO_VIDA;
  readonly filtros: { valor: Filtro; nome: string }[] = [
    { valor: 'TODOS', nome: 'Todos' }, { valor: 'ACAO', nome: 'Ações' },
    { valor: 'FII', nome: 'FIIs' }, { valor: 'RENDA_FIXA', nome: 'Renda fixa' }
  ];

  modo = signal<Modo>('carregando');
  ativos = signal<Ativo[]>([]);
  posicoes = signal<Posicao[]>([]);
  saldo = signal<number | null>(null);
  filtro = signal<Filtro>('TODOS');
  busca = signal('');
  atualizadoEm = signal<Date | null>(null);

  ordem = signal<Ordem | null>(null);
  operando = signal(false);
  mensagem = signal<{ tipo: 'ok' | 'erro'; texto: string } | null>(null);

  private dialogo = viewChild<ElementRef<HTMLDialogElement>>('dialogo');

  constructor() {
    // Abre/fecha o <dialog> conforme a ordem
    effect(() => {
      const d = this.dialogo()?.nativeElement;
      if (!d) return;
      if (this.ordem() && !d.open) d.showModal();
      else if (!this.ordem() && d.open) d.close();
    });

    const timer = setInterval(() => { if (this.modo() === 'api') this.atualizarCotacoes(); }, INTERVALO_COTACOES_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  // ── Derivados ────────────────────────────────────────────────────────────
  ativosFiltrados = computed(() => {
    const f = this.filtro();
    const b = this.busca().trim().toUpperCase();
    return this.ativos().filter(a =>
      (f === 'TODOS' || a.tipo === f) &&
      (!b || a.ticker.includes(b) || a.nome.toUpperCase().includes(b)));
  });

  carteiraView = computed(() => this.posicoes().map(p => {
    const valor = p.quantidade * p.precoAtual;
    const custo = p.quantidade * p.precoMedio;
    return { ...p, valor, lucro: valor - custo, lucroPct: custo > 0 ? ((valor - custo) / custo) * 100 : 0 };
  }));

  valorCarteira = computed(() => this.carteiraView().reduce((s, p) => s + p.valor, 0));
  lucroTotal = computed(() => this.carteiraView().reduce((s, p) => s + p.lucro, 0));
  patrimonio = computed(() => (this.saldo() ?? 0) + this.valorCarteira());

  /** Detalhes da ordem aberta (custo, limites, saldo depois, aviso sobre vidas). */
  resumoOrdem = computed(() => {
    const o = this.ordem();
    if (!o) return null;
    const saldo = this.saldo() ?? 0;
    const total = o.ativo.preco * o.quantidade;
    const max = o.lado === 'compra'
      ? Math.floor(saldo / o.ativo.preco)
      : (this.posicoes().find(p => p.ticker === o.ativo.ticker)?.quantidade ?? 0);
    const saldoDepois = o.lado === 'compra' ? saldo - total : saldo + total;
    return {
      total, max, saldoDepois,
      valida: o.quantidade >= 1 && o.quantidade <= max,
      avisoVida: o.lado === 'compra' && saldo >= CUSTO_VIDA && saldoDepois < CUSTO_VIDA
    };
  });

  // ── Carregamento ─────────────────────────────────────────────────────────
  ngOnInit() { this.carregar(); }

  carregar() {
    const id = this.auth.getJogadorId();
    this.modo.set('carregando');
    forkJoin({
      ativos: this.simulador.listarAtivos().pipe(catchError(() => of(null))),
      posicoes: this.simulador.posicoes(id).pipe(catchError(() => of(null))),
      saldo: this.carteira.buscarSaldo(id).pipe(catchError(() => of(null)))
    }).subscribe(({ ativos, posicoes, saldo }) => {
      if (ativos && ativos.length) {
        this.ativos.set(ativos);
        this.posicoes.set(posicoes ?? []);
        this.saldo.set(saldo);
        this.atualizadoEm.set(new Date());
        this.modo.set('api');
      } else {
        // Backend do simulador ainda não respondeu: demonstração local, nada é salvo
        this.ativos.set(ATIVOS_DEMO);
        this.posicoes.set([]);
        this.saldo.set(saldo ?? 200);
        this.atualizadoEm.set(null);
        this.modo.set('demo');
      }
    });
  }

  private atualizarCotacoes() {
    this.simulador.listarAtivos().subscribe({
      next: lista => {
        if (!lista.length) return;
        this.ativos.set(lista);
        const preco = new Map(lista.map(a => [a.ticker, a.preco]));
        this.posicoes.update(ps => ps.map(p => ({ ...p, precoAtual: preco.get(p.ticker) ?? p.precoAtual })));
        this.atualizadoEm.set(new Date());
      },
      error: () => {}
    });
  }

  // ── Ordens ───────────────────────────────────────────────────────────────
  abrirOrdem(ativo: Ativo, lado: 'compra' | 'venda') {
    this.mensagem.set(null);
    this.ordem.set({ ativo, lado, quantidade: 1 });
  }

  fecharOrdem() { if (!this.operando()) this.ordem.set(null); }

  /** Esc: não fecha enquanto a ordem está sendo enviada. */
  aoCancelarDialogo(ev: Event) {
    ev.preventDefault();
    this.fecharOrdem();
  }

  /** Clique no fundo escuro (fora do cartão) fecha a janela. */
  aoClicarDialogo(ev: MouseEvent) {
    if (ev.target === this.dialogo()?.nativeElement) this.fecharOrdem();
  }

  definirQuantidade(ev: Event) {
    const v = Math.floor(Number((ev.target as HTMLInputElement).value));
    this.ordem.update(o => o && { ...o, quantidade: Number.isFinite(v) ? Math.max(v, 0) : 0 });
  }

  ajustarQuantidade(delta: number) {
    this.ordem.update(o => o && { ...o, quantidade: Math.max(o.quantidade + delta, 1) });
  }

  usarMaximo() {
    const r = this.resumoOrdem();
    if (r && r.max > 0) this.ordem.update(o => o && { ...o, quantidade: r.max });
  }

  confirmarOrdem() {
    const o = this.ordem();
    const r = this.resumoOrdem();
    if (!o || !r?.valida || this.operando()) return; // evita clique duplo

    if (this.modo() === 'demo') { this.executarDemo(o, r.total); return; }

    const id = this.auth.getJogadorId();
    const req = o.lado === 'compra'
      ? this.simulador.comprar(id, o.ativo.ticker, o.quantidade)
      : this.simulador.vender(id, o.ativo.ticker, o.quantidade);

    this.operando.set(true);
    req.subscribe({
      next: () => {
        // Servidor confirmou: relê saldo e carteira (fonte da verdade) e avisa o header
        forkJoin({
          saldo: this.carteira.buscarSaldo(id).pipe(catchError(() => of(null))),
          posicoes: this.simulador.posicoes(id).pipe(catchError(() => of(null)))
        }).subscribe(({ saldo, posicoes }) => {
          if (saldo !== null) { this.saldo.set(saldo); this.jogadores.notificarMoedas(saldo); }
          if (posicoes) this.posicoes.set(posicoes);
          this.operando.set(false);
          this.ordem.set(null);
          this.mensagem.set({ tipo: 'ok', texto: this.textoSucesso(o) });
        });
      },
      error: e => {
        console.error('Erro na ordem do simulador:', e);
        this.operando.set(false);
        const s = e?.status;
        this.mensagem.set({ tipo: 'erro', texto:
          s === 400 || s === 402 || s === 409 ? 'Moedas ou quantidade insuficientes para esta ordem.' :
          s === 404 ? 'O simulador ainda não está disponível no servidor.' :
          s === 0   ? 'Sem conexão com o servidor. Tente novamente.' :
                      'Não foi possível concluir a ordem. Tente novamente.' });
      }
    });
  }

  /** Demonstração: altera só a cópia local (as moedas reais não mudam). */
  private executarDemo(o: Ordem, total: number) {
    const { ativo, quantidade } = o;
    this.posicoes.update(ps => {
      const atual = ps.find(p => p.ticker === ativo.ticker);
      if (o.lado === 'compra') {
        if (!atual) return [...ps, { ticker: ativo.ticker, nome: ativo.nome, tipo: ativo.tipo, quantidade, precoMedio: ativo.preco, precoAtual: ativo.preco }];
        const q = atual.quantidade + quantidade;
        return ps.map(p => p === atual ? { ...p, quantidade: q, precoMedio: (p.precoMedio * p.quantidade + total) / q } : p);
      }
      return ps.map(p => p === atual ? { ...p, quantidade: p.quantidade - quantidade } : p).filter(p => p.quantidade > 0);
    });
    this.saldo.update(s => (s ?? 0) + (o.lado === 'compra' ? -total : total));
    this.ordem.set(null);
    this.mensagem.set({ tipo: 'ok', texto: this.textoSucesso(o) + ' (demonstração)' });
  }

  private textoSucesso(o: Ordem) {
    return `${o.lado === 'compra' ? 'Compra' : 'Venda'} de ${o.quantidade} ${o.ativo.ticker} concluída.`;
  }

  // ── Exibição ─────────────────────────────────────────────────────────────
  posicaoDe(ticker: string) { return this.posicoes().find(p => p.ticker === ticker)?.quantidade ?? 0; }
  ativoDaPosicao(p: Posicao): Ativo {
    return this.ativos().find(a => a.ticker === p.ticker)
      ?? { ticker: p.ticker, nome: p.nome, tipo: p.tipo, preco: p.precoAtual, variacaoDia: null };
  }
  nomeTipo(t: TipoAtivo) { return t === 'ACAO' ? 'Ação' : t === 'FII' ? 'FII' : 'Renda fixa'; }
  corTipo(t: TipoAtivo) {
    return t === 'ACAO' ? 'bg-sky-500/15 text-sky-300' : t === 'FII' ? 'bg-purple-500/15 text-purple-300' : 'bg-amber-500/15 text-amber-300';
  }
  moedas(v: number, casas = 2) {
    return v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
  }
  sinal(v: number) { return v > 0 ? '+' : ''; }
}

/** Preços FICTÍCIOS só para a demonstração (já em moedas do jogo). */
const ATIVOS_DEMO: Ativo[] = [
  { ticker: 'PETR4',  nome: 'Petrobras PN',            tipo: 'ACAO',       preco: 38.5,  variacaoDia: 1.2 },
  { ticker: 'VALE3',  nome: 'Vale ON',                 tipo: 'ACAO',       preco: 61.2,  variacaoDia: -0.8 },
  { ticker: 'ITUB4',  nome: 'Itaú Unibanco PN',        tipo: 'ACAO',       preco: 34.9,  variacaoDia: 0.4 },
  { ticker: 'WEGE3',  nome: 'WEG ON',                  tipo: 'ACAO',       preco: 42.1,  variacaoDia: -1.5 },
  { ticker: 'MXRF11', nome: 'Maxi Renda FII',          tipo: 'FII',        preco: 9.8,   variacaoDia: 0.2 },
  { ticker: 'HGLG11', nome: 'CSHG Logística FII',      tipo: 'FII',        preco: 158.0, variacaoDia: -0.3 },
  { ticker: 'SELIC',  nome: 'Tesouro Selic (fração)',  tipo: 'RENDA_FIXA', preco: 15.0,  variacaoDia: 0.04 },
  { ticker: 'CDB100', nome: 'CDB 100% do CDI (cota)',  tipo: 'RENDA_FIXA', preco: 10.0,  variacaoDia: 0.04 }
];
