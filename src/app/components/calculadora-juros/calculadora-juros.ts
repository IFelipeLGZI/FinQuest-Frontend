import { Component, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

interface LinhaAno {
  ano: number;
  investido: number; // valor inicial + aportes até o fim do ano
  juros: number;     // rendimento acumulado
  total: number;
}

interface Predefinicao { nome: string; taxa: number; }

@Component({
  selector: 'app-calculadora-juros',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './calculadora-juros.html'
})
export class CalculadoraJuros {
  // Entradas
  valorInicial = signal(1000);
  aporteMensal = signal(200);
  taxaAnual    = signal(10);  // % ao ano
  anos         = signal(10);

  /** Taxas apenas ilustrativas: o usuário pode editar à vontade. */
  readonly predefinicoes: Predefinicao[] = [
    { nome: 'Conservador', taxa: 6 },
    { nome: 'Moderado',    taxa: 10 },
    { nome: 'Arrojado',    taxa: 14 }
  ];

  /** Taxa mensal equivalente à taxa anual informada. */
  taxaMensal = computed(() => Math.pow(1 + this.taxaAnual() / 100, 1 / 12) - 1);

  /** Evolução ano a ano (aporte feito no fim de cada mês, juros compostos mensais). */
  linhas = computed<LinhaAno[]>(() => {
    const i = this.taxaMensal();
    const aporte = this.aporteMensal();
    let total = this.valorInicial();
    let investido = this.valorInicial();
    const out: LinhaAno[] = [];

    for (let ano = 1; ano <= this.anos(); ano++) {
      for (let m = 0; m < 12; m++) {
        total = total * (1 + i) + aporte;
        investido += aporte;
      }
      out.push({ ano, investido, juros: total - investido, total });
    }
    return out;
  });

  resumo = computed(() => {
    const ult = this.linhas().at(-1);
    const inicial = this.valorInicial();
    return ult ?? { ano: 0, investido: inicial, juros: 0, total: inicial };
  });

  /** % do total final que veio de juros. */
  percentualJuros = computed(() => {
    const r = this.resumo();
    return r.total > 0 ? Math.round((r.juros / r.total) * 100) : 0;
  });

  maiorTotal = computed(() => Math.max(...this.linhas().map(l => l.total), 1));

  // ── Entradas ─────────────────────────────────────────────────────────────
  /** Lê um número do input, limitando ao intervalo [min, max]. */
  definir(alvo: 'valorInicial' | 'aporteMensal' | 'taxaAnual' | 'anos', ev: Event, min: number, max: number) {
    const bruto = Number((ev.target as HTMLInputElement).value);
    const v = Number.isFinite(bruto) ? Math.min(Math.max(bruto, min), max) : min;
    this[alvo].set(alvo === 'anos' ? Math.round(v) : v);
  }

  /** Formata em reais sem depender de registerLocaleData. */
  brl(v: number, casas = 2) {
    return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: casas, maximumFractionDigits: casas });
  }

  usarPredefinicao(p: Predefinicao) { this.taxaAnual.set(p.taxa); }

  alturaInvestido(l: LinhaAno) { return (l.investido / this.maiorTotal()) * 100; }
  alturaJuros(l: LinhaAno)     { return (l.juros / this.maiorTotal()) * 100; }
}
