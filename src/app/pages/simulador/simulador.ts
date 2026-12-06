import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DashboardLayout } from '../../components/dashboard-layout/dashboard-layout';
import { MercadoSimulado } from '../../components/mercado-simulado/mercado-simulado';
import { CalculadoraJuros } from '../../components/calculadora-juros/calculadora-juros';

type Aba = 'mercado' | 'renda-fixa';

@Component({
  selector: 'app-simulador',
  standalone: true,
  imports: [CommonModule, DashboardLayout, MercadoSimulado, CalculadoraJuros],
  templateUrl: './simulador.html'
})
export class Simulador {
  aba = signal<Aba>('mercado');
  readonly abas: { valor: Aba; nome: string }[] = [
    { valor: 'mercado', nome: 'Mercado' },
    { valor: 'renda-fixa', nome: 'Calculadora de juros' }
  ];
}
