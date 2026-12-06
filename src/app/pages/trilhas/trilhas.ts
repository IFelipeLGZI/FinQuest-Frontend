import { Component, signal, computed, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Observable, forkJoin, of, throwError } from 'rxjs';
import { catchError, map, switchMap, tap } from 'rxjs/operators';
import { RouterModule } from '@angular/router';
import { DashboardLayout } from '../../components/dashboard-layout/dashboard-layout';
import { AuthService } from '../../services/auth.service';
import { JogadorService } from '../../services/jogador.service';
import { CarteiraService } from '../../services/carteira.service';
import { LojaService, CUSTO_VIDA } from '../../services/loja.service';
import { TrocarVida } from '../../components/trocar-vida/trocar-vida';
import { environment } from '../../../environments/environment';

interface Termo    { id: number; nome: string; definicao: string; exemplo?: string; ordem: number; }
interface Questao  { idQuestao: number; enunciado: string; alternativas: string[]; respostaCorreta: number; }
interface Licao    { idLicao: number; titulo: string; conteudo: string; vidasJogador: number; recompensaXP: number; recompensaCredito: number; questoes: Questao[]; termos: Termo[]; }
interface Nivel    { numNivel: number; titulo: string; xpMinimo: number; licoes: Licao[]; }

type Fase = 'aula' | 'quiz' | 'concluida' | 'sem-vidas';
type EnvioStatus = 'idle' | 'enviando' | 'ok' | 'erro';

interface ResultadoLicao {
  xp: number;                 // XP da lição
  moedas: number;             // moedas da lição
  xpTotal: number | null;     // XP total confirmado pelo servidor
  nivelAntes: number;
  nivelDepois: number | null; // nível confirmado pelo servidor
  saldo: number | null;       // saldo de moedas confirmado pelo servidor
}

/** Vidas usadas se o servidor não informar vidasJogador. */
const VIDAS_PADRAO = 3;

@Component({
  selector: 'app-trilhas',
  standalone: true,
  imports: [CommonModule, RouterModule, DashboardLayout, TrocarVida],
  templateUrl: './trilhas.html',
  styleUrls: ['./trilhas.css']
})
export class Trilhas implements OnInit {
  private http           = inject(HttpClient);
  private authService    = inject(AuthService);
  private jogadorService = inject(JogadorService);
  private carteiraService = inject(CarteiraService);
  private lojaService = inject(LojaService);
  private apiUrl         = environment.apiUrl;

  niveis         = signal<Nivel[]>([]);
  carregando     = signal(true);
  licaoAtiva     = signal<Licao | null>(null);
  fase           = signal<Fase>('aula');

  // Quiz state
  questaoIndex   = signal(0);
  resposta       = signal<number | null>(null);
  feedback       = signal<'correta' | 'incorreta' | null>(null);
  vidas          = signal(3);   // vidas da CONTA durante a lição
  acertos        = signal(0);

  // Vidas perdidas que ainda não foram descontadas no servidor.
  // Fica fora do reset da lição: se um envio falhar, a perda não some.
  private vidasPendentes = 0;
  salvandoVidas  = signal(false);
  /** true quando o jogador tentou abrir a lição já com 0 vidas. */
  semVidasNoInicio = signal(false);

  // Resultado / recompensas
  envio          = signal<EnvioStatus>('idle');
  resultado      = signal<ResultadoLicao | null>(null);
  private xpEnviado      = false;
  private moedasEnviadas = false;

  // Compra de vida (tela "sem vidas")
  readonly custoVida = CUSTO_VIDA;
  saldo          = signal<number | null>(null);
  compra         = signal<'idle' | 'comprando' | 'erro'>('idle');
  compraMsg      = signal('');
  podeComprar    = computed(() => this.saldo() !== null && this.saldo()! >= CUSTO_VIDA);

  // Aviso inline (substitui o alert de lição bloqueada)
  aviso          = signal('');

  /** Saldo mostrado na tela de resultado (já com as moedas da lição). */
  saldoTela = computed(() => this.resultado()?.saldo ?? this.saldo());

  /** Vidas da conta = valor salvo no servidor menos as perdas ainda não enviadas. */
  private vidasDaConta(): number {
    const salvas = this.authService.getJogadorAtual()?.vidasJogador ?? VIDAS_PADRAO;
    return Math.max(salvas - this.vidasPendentes, 0);
  }

  get xpAtual(): number { return this.authService.getJogadorAtual()?.xpPlayer ?? 0; }
  subiuDeNivel = computed(() => {
    const r = this.resultado();
    return !!r && r.nivelDepois !== null && r.nivelDepois > r.nivelAntes;
  });

  // Aula state
  termoAtivo     = signal<number>(0);

  questaoAtual = computed(() => {
    const l = this.licaoAtiva();
    return l ? l.questoes[this.questaoIndex()] : null;
  });

  progressoLicao = computed(() => {
    const l = this.licaoAtiva();
    return l ? (this.questaoIndex() / l.questoes.length) * 100 : 0;
  });

  ngOnInit() { this.carregarDados(); }

  carregarDados() {
    forkJoin({
      niveis: this.http.get<any[]>(`${this.apiUrl}/niveis/listar`),
      licoes: this.http.get<any[]>(`${this.apiUrl}/licoes/listar`)
    }).subscribe({
      next: ({ niveis: nd, licoes: ld }) => {
        const ids = ld.map((l: any) => l.id);
        if (!ids.length) { this.montar(nd, ld, {}, {}); return; }

        const questaoReqs: Record<number, any> = {};
        const termoReqs:   Record<number, any> = {};
        ids.forEach((id: number) => {
          questaoReqs[id] = this.http.get<any[]>(`${this.apiUrl}/questoes/licao/${id}`).pipe(catchError(() => of([])));
          termoReqs[id]   = this.http.get<any[]>(`${this.apiUrl}/termos/licao/${id}`).pipe(catchError(() => of([])));
        });

        forkJoin({
          questoes: forkJoin(questaoReqs),
          termos:   forkJoin(termoReqs)
        }).subscribe({
          next: ({ questoes, termos }) =>
            this.montar(nd, ld, questoes as Record<number, any[]>, termos as Record<number, any[]>),
          error: () => this.montar(nd, ld, {}, {})
        });
      },
      error: () => { this.carregarMockados(); this.carregando.set(false); }
    });
  }

  private montar(nd: any[], ld: any[], qPorLicao: Record<number, any[]>, tPorLicao: Record<number, any[]>) {
    const niveis: Nivel[] = nd.map(n => ({
      numNivel: n.numeroNivel,
      titulo:   n.titulo,
      xpMinimo: (n.numeroNivel - 1) * 100,
      licoes:   ld.filter((l: any) => l.nivelId === n.id).map((l: any) => ({
        idLicao:           l.id,
        titulo:            l.titulo,
        conteudo:          l.conteudo ?? '',
        vidasJogador:      3,
        recompensaXP:      l.xpRecompensa    ?? 100,
        recompensaCredito: l.moedaRecompensa ?? 25,
        termos: (tPorLicao[l.id] ?? []).map((t: any) => ({
          id:       t.id,
          nome:     t.nome,
          definicao: t.definicao,
          exemplo:  t.exemplo ?? null,
          ordem:    t.ordem   ?? 0
        })),
        questoes: (qPorLicao[l.id] ?? []).map((q: any) => ({
          idQuestao:       q.id,
          enunciado:       q.enunciado,
          alternativas:    [q.alternativaA, q.alternativaB, q.alternativaC, q.alternativaD].filter(Boolean),
          respostaCorreta: ['A','B','C','D'].indexOf(q.respostaCorreta)
        }))
      }))
    }));
    niveis.sort((a, b) => a.numNivel - b.numNivel);
    this.niveis.set(niveis);
    this.carregando.set(false);
  }

  // ── Iniciar ──────────────────────────────────────────────────────────────
  iniciarLicao(licao: Licao, nivelXpMinimo: number = 0) {
    const xpAtual = this.xpAtual;
    if (xpAtual < nivelXpMinimo) {
      this.aviso.set(`Você precisa de ${nivelXpMinimo} XP para acessar esta lição. Você tem ${xpAtual} XP.`);
      return;
    }
    this.aviso.set('');
    this.compra.set('idle');
    this.compraMsg.set('');
    this.acertos.set(0);
    this.envio.set('idle');
    this.resultado.set(null);
    this.xpEnviado = false;
    this.moedasEnviadas = false;
    this.licaoAtiva.set(licao);
    this.vidas.set(this.vidasDaConta());
    this.questaoIndex.set(0);
    this.resposta.set(null);
    this.feedback.set(null);
    this.termoAtivo.set(0);

    // Sem vidas na conta: não começa a lição, oferece a troca de moedas
    this.semVidasNoInicio.set(this.vidas() <= 0);
    if (this.semVidasNoInicio()) {
      this.fase.set('sem-vidas');
      this.carregarSaldo();
      return;
    }
    const temAula = (licao.conteudo?.trim().length > 0) || (licao.termos.length > 0);
    this.fase.set(temAula ? 'aula' : 'quiz');
  }

  sairLicao() {
    // Saiu no meio do quiz: as vidas perdidas também contam
    this.salvarVidas$().subscribe();
    this.licaoAtiva.set(null);
  }

  // ── Aula ─────────────────────────────────────────────────────────────────
  avancarTermo() {
    const l = this.licaoAtiva();
    if (!l) return;
    if (this.termoAtivo() < l.termos.length - 1) this.termoAtivo.update(v => v + 1);
  }

  recuarTermo() {
    if (this.termoAtivo() > 0) this.termoAtivo.update(v => v - 1);
  }

  iniciarQuiz() {
    this.questaoIndex.set(0);
    this.resposta.set(null);
    this.feedback.set(null);
    this.fase.set('quiz');
  }

  // ── Quiz ──────────────────────────────────────────────────────────────────
  selecionarAlternativa(i: number) {
    if (this.feedback() !== null) return;
    this.resposta.set(i);
  }

  confirmarResposta() {
    const sel = this.resposta();
    if (sel === null) return;
    const q = this.questaoAtual();
    if (sel === q?.respostaCorreta) {
      this.feedback.set('correta');
      this.acertos.update(v => v + 1);
    } else {
      this.feedback.set('incorreta');
      this.vidas.update(v => v - 1);
      this.vidasPendentes++;
    }
  }

  proximaQuestao() {
    // Sem vidas: o jogador vê a resposta certa e só então a lição termina (sem recompensa)
    if (this.vidas() <= 0) {
      this.fase.set('sem-vidas');
      this.salvarVidas$().subscribe();
      this.carregarSaldo();
      return;
    }
    const next = this.questaoIndex() + 1;
    const l = this.licaoAtiva();
    if (l && next < l.questoes.length) {
      this.questaoIndex.set(next);
      this.resposta.set(null);
      this.feedback.set(null);
    } else {
      this.fase.set('concluida');
      this.enviarRecompensas();
    }
  }

  // ── Trocar moedas por vida ────────────────────────────────────────────────
  private carregarSaldo() {
    this.carteiraService.buscarSaldo(this.authService.getJogadorId()).subscribe({
      next: v => this.saldo.set(v),
      error: () => this.saldo.set(null)
    });
  }

  comprarVida() {
    if (this.compra() === 'comprando') return; // evita clique duplo = cobrança dupla
    this.compra.set('comprando');
    this.compraMsg.set('');

    // Primeiro desconta as vidas perdidas, depois compra (o servidor fica sempre certo)
    this.salvarVidas$().pipe(
      switchMap(ok => ok ? this.lojaService.trocarMoedasPorVida()
                         : throwError(() => ({ status: -1 })))
    ).subscribe({
      next: ({ saldo, jogador }) => {
        if (saldo !== null) this.saldo.set(saldo);
        const vidas = jogador?.vidasJogador ?? 1;
        if (!jogador) this.authService.atualizarSessao({ vidasJogador: vidas });
        this.compra.set('idle');

        if (this.semVidasNoInicio()) {
          // Ainda nem tinha começado: abre a lição do início
          const l = this.licaoAtiva();
          if (l) this.iniciarLicao(l, 0);
        } else {
          this.vidas.set(vidas);
          this.proximaQuestao(); // continua da próxima questão com a vida comprada
        }
      },
      error: (e) => {
        console.error('Erro ao comprar vida:', e);
        this.compra.set('erro');
        this.compraMsg.set(e?.status === -1
          ? 'Não foi possível salvar as vidas perdidas. Tente novamente.'
          : this.lojaService.mensagemErro(e));
        this.carregarSaldo();
      }
    });
  }

  /** Troca feita no card da tela de resultado. */
  aoComprarVidaNoResultado(e: { saldo: number | null; vidas: number | null }) {
    if (e.saldo !== null) {
      this.saldo.set(e.saldo);
      this.resultado.update(r => r && { ...r, saldo: e.saldo });
    }
    if (e.vidas !== null) this.vidas.set(e.vidas);
  }

  // ── Vidas: desconta no servidor as que foram perdidas ──────────────────────
  /** Envia as perdas pendentes. Emite true se não sobrou nada pendente. */
  private salvarVidas$(): Observable<boolean> {
    const n = this.vidasPendentes;
    if (n <= 0) return of(true);
    if (this.salvandoVidas()) return of(false); // evita descontar em dobro

    this.salvandoVidas.set(true);
    return this.jogadorService.alterarVidas(this.authService.getJogadorId(), -n).pipe(
      tap(j => {
        this.vidasPendentes -= n;
        if (j?.vidasJogador !== undefined && j?.vidasJogador !== null) {
          this.authService.atualizarSessao({ vidasJogador: j.vidasJogador });
        }
      }),
      map(() => this.vidasPendentes <= 0),
      catchError(e => { console.error('Erro ao salvar vidas:', e); return of(false); }),
      tap({ finalize: () => this.salvandoVidas.set(false) })
    );
  }

  tentarNovamente() {
    const l = this.licaoAtiva();
    if (l) this.iniciarLicao(l, 0);
  }

  // ── Resultado: envia XP + moedas UMA vez, assim que a lição termina ─────────
  // Cada envio é controlado separadamente: se um falhar, o "tentar novamente"
  // reenvia só o que faltou (evita creditar XP/moedas em dobro).
  private enviarRecompensas() {
    const licao = this.licaoAtiva();
    if (!licao) return;

    const jogadorId = this.authService.getJogadorId();
    const nivelAntes = this.authService.getJogadorAtual()?.nivelAtual ?? 1;

    if (!this.resultado()) {
      this.resultado.set({
        xp: licao.recompensaXP, moedas: licao.recompensaCredito,
        xpTotal: null, nivelAntes, nivelDepois: null, saldo: null
      });
    }
    this.executarEnvio(licao, jogadorId);
  }

  reenviarRecompensas() {
    const licao = this.licaoAtiva();
    if (!licao || this.envio() === 'enviando') return;
    this.executarEnvio(licao, this.authService.getJogadorId());
  }

  private executarEnvio(licao: Licao, jogadorId: number) {
    const tarefas: Observable<boolean>[] = [];

    if (!this.xpEnviado && licao.recompensaXP > 0) {
      tarefas.push(
        this.jogadorService.darXp(jogadorId, licao.recompensaXP).pipe(
          tap(j => {
            this.xpEnviado = true;
            this.authService.atualizarSessao({ xpPlayer: j.xpPlayer, nivelAtual: j.nivelAtual });
            this.resultado.update(r => r && { ...r, xpTotal: j.xpPlayer, nivelDepois: j.nivelAtual });
          }),
          map(() => true),
          catchError(e => { console.error('Erro ao guardar XP:', e); return of(false); })
        )
      );
    }

    if (!this.moedasEnviadas && licao.recompensaCredito > 0) {
      tarefas.push(
        this.carteiraService.adicionar(jogadorId, licao.recompensaCredito).pipe(
          tap(saldo => {
            this.moedasEnviadas = true;
            if (saldo !== null) {
              this.jogadorService.notificarMoedas(saldo);
              this.resultado.update(r => r && { ...r, saldo });
            }
          }),
          map(() => true),
          catchError(e => { console.error('Erro ao creditar moedas:', e); return of(false); })
        )
      );
    }

    if (this.vidasPendentes > 0) tarefas.push(this.salvarVidas$());

    if (!tarefas.length) { this.envio.set('ok'); this.atualizarSaldoResultado(); return; }

    this.envio.set('enviando');
    forkJoin(tarefas).subscribe(oks => {
      this.envio.set(oks.every(Boolean) ? 'ok' : 'erro');
      this.atualizarSaldoResultado();
    });
  }

  /** Garante o saldo na tela de resultado para o card de troca de vidas. */
  private atualizarSaldoResultado() {
    if (this.resultado()?.saldo == null) this.carregarSaldo();
  }

  voltarParaTrilhas() {
    if (this.envio() === 'enviando') return; // não perde o envio em andamento
    this.sairLicao();
  }

  // ── Mock ──────────────────────────────────────────────────────────────────
  private carregarMockados() {
    this.niveis.set([{
      numNivel: 1, titulo: 'Introdução à Economia Pessoal', xpMinimo: 0,
      licoes: [
        {
          idLicao: 101, titulo: 'O Valor do Dinheiro', vidasJogador: 3, recompensaXP: 100, recompensaCredito: 25,
          conteudo: 'Dinheiro é um meio de troca aceite por todos numa economia. Entender o seu valor é o primeiro passo para gerir bem as finanças pessoais.',
          termos: [
            { id: 1, nome: 'Reserva de Emergência', definicao: 'Valor poupado para cobrir gastos imprevistos, como problemas de saúde ou perda de emprego.', exemplo: 'Poupar 3 a 6 meses de despesas mensais numa conta separada.', ordem: 0 },
            { id: 2, nome: 'Liquidez', definicao: 'Facilidade com que um ativo pode ser convertido em dinheiro sem perda de valor.', exemplo: 'Dinheiro em conta à ordem tem alta liquidez; um imóvel tem baixa liquidez.', ordem: 1 },
            { id: 3, nome: 'Orçamento Pessoal', definicao: 'Plano que organiza receitas e despesas para um período, ajudando a controlar o dinheiro.', exemplo: 'Registar salário, renda, alimentação e separar o restante para poupança.', ordem: 2 }
          ],
          questoes: [{ idQuestao: 1, enunciado: 'O que representa o conceito de "Reserva de Emergência"?', alternativas: ['Dinheiro para viagens.','Valor poupado para gastos imprevistos.','Limite do cartão de crédito.','Montante na bolsa de valores.'], respostaCorreta: 1 }]
        }
      ]
    }]);
  }
}
