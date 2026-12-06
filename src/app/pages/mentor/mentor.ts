import { Component, signal, ViewChild, ElementRef, AfterViewChecked, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DashboardLayout } from '../../components/dashboard-layout/dashboard-layout';
import { AuthService } from '../../services/auth.service';
import { MentorService } from '../../services/mentor.service';

interface ChatMessage { role: 'user' | 'ai'; text: string; }

@Component({
  selector: 'app-mentor',
  standalone: true,
  imports: [CommonModule, FormsModule, DashboardLayout],
  templateUrl: './mentor.html',
  styleUrls: ['./mentor.css']
})
export class Mentor implements AfterViewChecked {
  @ViewChild('chatScroll') private chatScroll!: ElementRef;
  private authService = inject(AuthService);
  private mentorService = inject(MentorService);

  chatInput = '';
  chatHistory = signal<ChatMessage[]>([]);
  isTyping = signal(false);

  get nivel() { return this.authService.getJogadorAtual()?.nivelAtual ?? 1; }
  get nome()  { return this.authService.getJogadorAtual()?.nomePlayer ?? 'Jogador'; }

  ngAfterViewChecked() {
    if (this.chatScroll) {
      try { this.chatScroll.nativeElement.scrollTop = this.chatScroll.nativeElement.scrollHeight; } catch {}
    }
  }

  async askMentor() {
    if (!this.chatInput.trim() || this.isTyping()) return;
    const msg = this.chatInput.trim();
    this.chatHistory.update(h => [...h, { role: 'user', text: msg }]);
    this.chatInput = '';
    this.isTyping.set(true);

    const resposta = await this.mentorService.perguntar(msg);
    this.chatHistory.update(h => [...h, { role: 'ai', text: resposta }]);
    this.isTyping.set(false);
  }
}
