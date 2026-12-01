import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, of, catchError, map } from 'rxjs';


export interface RespuestasPayload {
  pregunta_id: string;
  valor: string;
  identificador_sesion: string;
}

@Injectable({ providedIn: 'root' })
export class RegistroSupabaseService {
  private readonly SUPABASE_URL = 'https://xjzcphcywxrsvoavnhkd.supabase.co';
  private readonly SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhqemNwaGN5d3hyc3ZvYXZuaGtkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ3NDg4MTIsImV4cCI6MjEwMDMyNDgxMn0.Ddbdm4EFh1AQ0g2hgWq0jCr06K9Ad7yQ-4ZsHEa3ODY';
  private readonly SUPABASE_API_URL = `${this.SUPABASE_URL}/rest/v1`;

  constructor(private http: HttpClient) {}

  private headers() {
    return new HttpHeaders({
      apikey: this.SUPABASE_ANON_KEY,
      Authorization: `Bearer ${this.SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal'
    });
  }


    private headersConRetorno() {
    return new HttpHeaders({
        apikey: this.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${this.SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation'
    });
    }

guardarRespuestas(payload: RespuestasPayload): Observable<boolean> {
  const body = {
    pregunta_id: payload.pregunta_id,
    valor: (payload.valor || '').replace(/\D/g, ''),
    identificador_sesion: payload.identificador_sesion
  };

  return this.http
    .post(
      `${this.SUPABASE_API_URL}/respuestas`,
      body,
      { headers: this.headers() }
    )
    .pipe(
      map(() => true),
      catchError(err => {
        console.error('Supabase referido error', err);
        return of(false);
      })
    );
}


  
  private headersReturnRepresentation() {
    return {
      apikey: this.SUPABASE_ANON_KEY,
      Authorization: `Bearer ${this.SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation'
    };
  }
  
}
