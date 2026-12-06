import { Component, Input, Output, EventEmitter, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LojaService, CUSTO_VIDA, MAX_VIDAS } from '../../services/loja.service';

/**
 * Card "Trocar moedas por vidas".
 * Recebe saldo e vidas de quem o usa e avisa (evento `comprou`) quando
 * o servidor confirma a compra, já com os valores relidos do servidor.
 */
@Component({
  selector: 'app-trocar-vida',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './trocar-vida.html'
})
export class TrocarVida {
  private loja = inject(LojaService);

  @Input() set saldo(v: number | null) { this._saldo.set(v); }
  @Input() set vidas(v: number | null | undefined) { this._vidas.set(v ?? null); }
  @Output() comprou = new EventEmitter<{ saldo: number | null; vidas: number | null }>();

  readonly custo = CUSTO_VIDA;
  readonly maxVidas = MAX_VIDAS;

  _saldo = signal<number | null>(null);
  _vidas = signal<number | null>(null);
  estado = signal<'idle' | 'comprando' | 'ok' | 'erro'>('idle');
  mensagem = signal('');

  vidasCheias = computed(() => this._vidas() !== null && this._vidas()! >= MAX_VIDAS);
  faltam = computed(() => this._saldo() === null ? 0 : Math.max(CUSTO_VIDA - this._saldo()!, 0));
  podeComprar = computed(() =>
    this.estado() !== 'comprando' && this._saldo() !== null && this.faltam() === 0 && !this.vidasCheias()
  );
  coracoes = computed(() => Array.from({ length: MAX_VIDAS }, (_, i) => i < (this._vidas() ?? 0)));

  trocar() {
    if (!this.podeComprar()) return; // também evita clique duplo
    this.estado.set('comprando');
    this.mensagem.set('');

    this.loja.trocarMoedasPorVida().subscribe({
      next: ({ saldo, jogador }) => {
        const vidas = jogador?.vidasJogador ?? null;
        if (saldo !== null) this._saldo.set(saldo);
        if (vidas !== null) this._vidas.set(vidas);
        this.estado.set('ok');
        this.mensagem.set('+1 vida! ❤');
        this.comprou.emit({ saldo, vidas });
      },
      error: e => {
        console.error('Erro ao trocar moedas por vida:', e);
        this.estado.set('erro');
        this.mensagem.set(this.loja.mensagemErro(e));
      }
    });
  }
}
