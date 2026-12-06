import { Component, inject, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { SimuladoService } from '../../services/simulado.service';
import { LicaoService } from '../../services/licao.service';
import { Questao } from '../../models/questao.model';
import { Licao } from '../../models/nivel.model';
import { DashboardLayout } from '../../components/dashboard-layout/dashboard-layout';

interface Alternativa { letra: string; texto: string; }

/**
 * Simulador:
 *  - /simulados            -> escolhe a lição
 *  - /simulados/:licaoId   -> responde as questões e vê a revisão no final
 * Não concede XP/moedas (somente prática), como já era no código original.
 */
@Component({
  selector: 'app-simulados',
  standalone: true,
  imports: [CommonModule, DashboardLayout, RouterModule],
  templateUrl: './simulados.html',
  styleUrls: ['./simulados.css']
})
export class Simulados implements OnInit {
  private simuladoService = inject(SimuladoService);
  private licaoService = inject(LicaoService);
  private route = inject(ActivatedRoute);

  // seleção de lição
  licoes = signal<Licao[]>([]);
  carregandoLicoes = signal(false);
  erroLicoes = signal('');

  // simulado
  licaoId = signal<number | null>(null);
  questoes = signal<Questao[]>([]);
  carregando = signal(false);
  erro = signal('');
  indice = signal(0);
  respostas = signal<Record<number, string>>({});
  finalizado = signal(false);

  questaoAtual = computed(() => this.questoes()[this.indice()] ?? null);
  alternativasAtuais = computed(() => this.alternativas(this.questaoAtual()));
  respondidas = computed(() => Object.keys(this.respostas()).length);
  progresso = computed(() => this.questoes().length ? (this.respondidas() / this.questoes().length) * 100 : 0);
  pontuacao = computed(() => this.questoes().filter((q, i) => this.respostas()[i] === this.certa(q)).length);
  percentagem = computed(() => this.questoes().length ? Math.round((this.pontuacao() / this.questoes().length) * 100) : 0);

  ngOnInit() {
    this.route.paramMap.subscribe(params => {
      const id = params.get('licaoId');
      if (id && !isNaN(+id)) {
        this.licaoId.set(+id);
        this.carregarQuestoes();
      } else {
        this.licaoId.set(null);
        this.carregarLicoes();
      }
    });
  }

  carregarLicoes() {
    this.carregandoLicoes.set(true);
    this.erroLicoes.set('');
    this.licaoService.getLicoes().subscribe({
      next: l => { this.licoes.set(Array.isArray(l) ? l : []); this.carregandoLicoes.set(false); },
      error: () => { this.erroLicoes.set('Não foi possível carregar as lições. Verifique se o servidor está ativo.'); this.carregandoLicoes.set(false); }
    });
  }

  carregarQuestoes() {
    const id = this.licaoId();
    if (!id) return;
    this.carregando.set(true);
    this.erro.set('');
    this.reiniciarEstado();
    this.simuladoService.getQuestoesSimulado(id).subscribe({
      next: data => { this.questoes.set(Array.isArray(data) ? data : []); this.carregando.set(false); },
      error: err => {
        console.error(err);
        this.erro.set('Não foi possível carregar as questões. Verifique se o servidor está ativo.');
        this.carregando.set(false);
      }
    });
  }

  private reiniciarEstado() {
    this.indice.set(0);
    this.respostas.set({});
    this.finalizado.set(false);
  }

  refazer() { this.reiniciarEstado(); }

  // ── helpers ───────────────────────────────────────────
  alternativas(q: Questao | null): Alternativa[] {
    if (!q) return [];
    return ([
      { letra: 'A', texto: q.alternativaA }, { letra: 'B', texto: q.alternativaB },
      { letra: 'C', texto: q.alternativaC ?? '' }, { letra: 'D', texto: q.alternativaD ?? '' }
    ] as Alternativa[]).filter(a => a.texto && a.texto.trim().length > 0);
  }

  certa(q: Questao): string { return String(q.respostaCorreta ?? '').trim().toUpperCase(); }

  textoDa(q: Questao, letra: string | undefined): string {
    return this.alternativas(q).find(a => a.letra === letra)?.texto ?? '—';
  }

  // ── ações ─────────────────────────────────────────────
  selecionar(letra: string) {
    if (this.finalizado()) return;
    this.respostas.update(r => ({ ...r, [this.indice()]: letra }));
  }

  proxima() { if (this.indice() < this.questoes().length - 1) this.indice.update(i => i + 1); }
  anterior() { if (this.indice() > 0) this.indice.update(i => i - 1); }
  finalizar() { this.finalizado.set(true); }
}
