import { Component } from '@angular/core';
import { RouterModule } from '@angular/router';

// Página pública exigida pelo Google para publicar o login com Google (link da Política de Privacidade)
@Component({
  selector: 'app-privacidade',
  standalone: true,
  imports: [RouterModule],
  template: `
  <div class="min-h-screen bg-slate-950 text-slate-300 px-6 py-12">
    <div class="max-w-2xl mx-auto space-y-6 text-sm leading-relaxed">
      <h1 class="text-3xl font-bold text-white">Política de Privacidade do FinQuest</h1>
      <p>O FinQuest é um aplicativo educacional de finanças pessoais, desenvolvido como Projeto Integrador
        do curso de Desenvolvimento de Software Multiplataforma da FATEC Cotia.</p>

      <h2 class="text-lg font-semibold text-white">Quais dados coletamos</h2>
      <p>Ao criar uma conta, guardamos o seu nome e o seu e-mail. Se você entrar com o Google, recebemos do Google
        apenas o nome e o e-mail da sua conta. Também guardamos o seu progresso no app: lições concluídas,
        XP, nível, moedas virtuais, conquistas, metas que você cadastrar e operações no simulador.</p>

      <h2 class="text-lg font-semibold text-white">Para que usamos</h2>
      <p>Os dados servem só para o funcionamento do app: identificar você no login, salvar o seu progresso e montar
        o ranking, que mostra apenas o nome e o nível. Não vendemos nem compartilhamos dados com terceiros.</p>

      <h2 class="text-lg font-semibold text-white">Moedas e simulador</h2>
      <p>As moedas do FinQuest são virtuais e não têm valor em dinheiro. O simulador usa preços reais apenas como
        referência educativa. O FinQuest não recomenda investimentos.</p>

      <h2 class="text-lg font-semibold text-white">Exclusão dos dados</h2>
      <p>Você pode excluir a sua conta a qualquer momento: no app, abra o menu do seu perfil e escolha
        "Excluir conta". A conta e todos os dados ligados a ela (progresso, moedas, conquistas, metas e
        investimentos do simulador) são apagados na hora e não podem ser recuperados.</p>

      <a routerLink="/login" class="inline-block text-emerald-400 font-semibold hover:text-emerald-300">Voltar ao FinQuest</a>
    </div>
  </div>`
})
export class Privacidade {}
