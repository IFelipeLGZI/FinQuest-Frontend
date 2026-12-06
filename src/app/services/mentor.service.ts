import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';

// O Mentor IA passa pelo backend (POST /mentor/perguntar).
// A chave do Gemini fica só no servidor: se ficasse aqui, qualquer visitante do site poderia copiá-la.
@Injectable({ providedIn: 'root' })
export class MentorService {
  private http = inject(HttpClient);

  async perguntar(mensagem: string): Promise<string> {
    try {
      const r = await firstValueFrom(
        this.http.post<{ resposta: string }>(`${environment.apiUrl}/mentor/perguntar`, { mensagem })
      );
      return r.resposta;
    } catch {
      return 'Não foi possível conectar ao serviço de IA.';
    }
  }
}
