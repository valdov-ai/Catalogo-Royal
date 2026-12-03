import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, of, catchError, map } from 'rxjs';

//#region Configuración y variables Tablero
export type EstadoSeguimiento = 'nuevo' | 'cita' | 'rellamar' | 'cancelado';

export interface SeguimientoEncuestaRow {
  identificador_sesion: string;
  estado: EstadoSeguimiento;
  motivo_cancelacion: string | null;
  actualizado_por: string | null;
  created_at: string;
  updated_at: string;
}

export interface CitaRegistro {
  id?: number;
  identificador_sesion: string;
  direccion: string;
  fecha_cita: string;
  notas?: string | null;
  creado_por?: string | null;
  created_at?: string;
}

export interface RellamadoRegistro {
  id?: number;
  identificador_sesion: string;
  fecha_rellamado: string;
  notas?: string | null;
  creado_por?: string | null;
  created_at?: string;
}

export interface RespuestaDbRow {
  id: number;
  pregunta_id: number;
  valor: string;
  identificador_sesion: string;
  created_at: string;
}

export interface EncuestaTarjeta {
  sesion: string;
  fechaCreacion: string;
  folio: string;
  nombre: string;
  telefono: string;
  telefonoLimpio: string;
  direccion: string;
  lugar: string;
  encuestador: string;
  gustaCocinar: string;
  personasCocina: string;
  utensilios: string;
  inversionSemanal: string;
  ocupacion: string;
  horarioLlamada: string;
  actitud: string;
  clasificacion: string;
  estado: EstadoSeguimiento;
  motivoCancelacion: string;
  citas: CitaRegistro[];
  rellamados: RellamadoRegistro[];
}
//#endregion

export interface IdRPOption {
  id: string;
  nombre: string;
}

export interface ClientePayload {
  nombre: string;
  direccion: string;
  ciudad: string;
  cp: string;
  telefonoCasa: string;
  telefonoCel: string;
  idRP: string;
  presentaciones: string;
}

export interface ReferidoPayload {
  nombre: string;
  telefono: string;
  direccion: string;
  observaciones: string;
}


export interface ProspectoPayload {
  nombre: string;
  email: string;
  telefono: string;
  mensaje: string;
}

export interface ReferidoLandingPayload {
  nombre: string;
  telefono: string;
  email: string;
  cp: string;
  origen: string; // ej. 'landing_sarten'
  utm_source: string; 
  utm_medium: string; 
  utm_campaign: string; 
  utm_term: string; 
  utm_content: string; 
}

export interface RespuestasPayload {
  pregunta_id: number;
  valor: string;
  identificador_sesion: string;
}

export interface RespuestaItem {
  pregunta_id: number;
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

  guardarCliente(payload: ClientePayload): Observable<{ id: string } | null> {
  const body = {
    nombre: payload.nombre,
    direccion: payload.direccion,
    ciudad: payload.ciudad,
    cp: payload.cp,
    telefono_casa: (payload.telefonoCasa || '').replace(/\D/g, ''),
    telefono_cel: (payload.telefonoCel || '').replace(/\D/g, ''),
    id_rp: payload.idRP,
    presentaciones: payload.presentaciones
  };

  return this.http
    .post<any[]>(
      `${this.SUPABASE_API_URL}/clientes?select=id`,
      body,
      { headers: this.headersConRetorno() }
    )
    .pipe(
      map(rows => rows?.[0] ? { id: rows[0].id } : null),
      catchError(err => {
        console.error('Supabase cliente error', err);
        return of(null);
      })
    );
}

private headersConRetorno() {
  return new HttpHeaders({
    apikey: this.SUPABASE_ANON_KEY,
    Authorization: `Bearer ${this.SUPABASE_ANON_KEY}`,
    'Content-Type': 'application/json',
    Prefer: 'return=representation'
  });
}

guardarReferido(clienteId: string, payload: ReferidoPayload): Observable<boolean> {
  const body = {
    cliente_id: clienteId,
    nombre: payload.nombre,
    telefono: (payload.telefono || '').replace(/\D/g, ''),
    direccion: payload.direccion,
    observaciones: payload.observaciones
  };

  return this.http
    .post(
      `${this.SUPABASE_API_URL}/referidos`,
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

 guardarReferidoLanding(payload: ReferidoLandingPayload): Observable<boolean> {
    const body = {
    cliente_id: "96020b51-096f-485e-8894-5b42ba94b55e",
    nombre: payload.nombre,
    telefono: (payload.telefono || '').replace(/\D/g, ''),
    direccion: payload.cp,
    email:payload.email,
    observaciones: payload.origen,
    utm_source: payload.utm_source,
    utm_medium: payload.utm_medium,
    utm_campaign: payload.utm_campaign,
    utm_term: payload.utm_term,
    utm_content: payload.utm_content
  };

  return this.http
    .post(
      `${this.SUPABASE_API_URL}/referidos`,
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

  obtenerIdRPOptions(): Observable<IdRPOption[]> {
    
    return this.http.get<IdRPOption[]>('assets/data/rps.json').pipe(
      catchError(err => {
        console.error('No se pudo cargar rps.json', err);
        return of([]);
      })
    );
  }

  validarReferidoGlobal(payload: Pick<ReferidoPayload, 'nombre' | 'telefono'>): Observable<boolean> {
    const nombre = encodeURIComponent(`eq.${payload.nombre.trim().toLowerCase()}`);
    const telefono = encodeURIComponent(`eq.${payload.telefono.trim()}`);
    return this.http
      .get<any[]>(
        `${this.SUPABASE_API_URL}/referidos?or=(nombre.${nombre},telefono.${telefono})&select=id`,
        { headers: this.headers() }
      )
      .pipe(
        map(rows => (rows?.length ?? 0) === 0),
        catchError(err => {
          console.error('Supabase duplicate check error', err);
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
  guardarProspecto(payload: ProspectoPayload): Observable<boolean> {
    const body = {
      nombre: payload.nombre.trim(),
      email: payload.email.trim(),
      telefono: payload.telefono.trim(),
      mensaje: payload.mensaje.trim()
    };

    return this.http
      .post(
        `${this.SUPABASE_API_URL}/prospectos`,
        body,
        { headers: this.headers() }
      )
      .pipe(
        map(() => true),
        catchError(err => {
          console.error('Prospecto error', err);
          return of(false);
        })
      );
  }

  guardarRespuestas(payload: RespuestasPayload): Observable<boolean> {
    const body = {
      pregunta_id: payload.pregunta_id,
      valor: payload.valor,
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
          console.error('respuestas error', err);
          return of(false);
        })
      );
  }

  guardarEncuestaCompleta(respuestas: RespuestaItem[]): Observable<boolean> {
    return this.http
      .post(
        `${this.SUPABASE_API_URL}/rpc/guardar_encuesta_completa`,
        { p_respuestas: respuestas },
        { headers: this.headers() }
      )
      .pipe(
        map(() => true),
        catchError((err) => {
          console.error('Error transaccional al guardar encuesta:', err);
          return of(false);
        })
      );
  }

//#region Metodos Tablero
  private construirHeadersConPrefer(prefer: string): HttpHeaders | Record<string, string> {
    const base = this.headers();
    if (base instanceof HttpHeaders) {
      return base.set('Prefer', prefer);
    }
    return {
      ...(base as Record<string, string>),
      Prefer: prefer,
    };
  }

  obtenerRespuestasRaw(): Observable<RespuestaDbRow[]> {
    return this.http.get<RespuestaDbRow[]>(
      `${this.SUPABASE_API_URL}/respuestas?select=id,pregunta_id,valor,identificador_sesion,created_at&order=created_at.desc`,
      { headers: this.headers() }
    );
  }

  obtenerSeguimientos(): Observable<SeguimientoEncuestaRow[]> {
    return this.http.get<SeguimientoEncuestaRow[]>(
      `${this.SUPABASE_API_URL}/seguimiento_encuestas?select=*`,
      { headers: this.headers() }
    );
  }

  obtenerCitasSeguimiento(): Observable<CitaRegistro[]> {
    return this.http.get<CitaRegistro[]>(
      `${this.SUPABASE_API_URL}/seguimiento_citas?select=*&order=fecha_cita.desc`,
      { headers: this.headers() }
    );
  }

  obtenerRellamadosSeguimiento(): Observable<RellamadoRegistro[]> {
    return this.http.get<RellamadoRegistro[]>(
      `${this.SUPABASE_API_URL}/seguimiento_rellamados?select=*&order=fecha_rellamado.desc`,
      { headers: this.headers() }
    );
  }

  upsertEstadoSeguimiento(payload: {
    identificador_sesion: string;
    estado: EstadoSeguimiento;
    motivo_cancelacion?: string | null;
    actualizado_por?: string | null;
  }): Observable<SeguimientoEncuestaRow[]> {
    return this.http.post<SeguimientoEncuestaRow[]>(
      `${this.SUPABASE_API_URL}/seguimiento_encuestas?on_conflict=identificador_sesion`,
      payload,
      { headers: this.construirHeadersConPrefer('resolution=merge-duplicates,return=representation') }
    );
  }

  agregarCitaSeguimiento(cita: CitaRegistro): Observable<CitaRegistro[]> {
    return this.http.post<CitaRegistro[]>(
      `${this.SUPABASE_API_URL}/seguimiento_citas`,
      cita,
      { headers: this.construirHeadersConPrefer('return=representation') }
    );
  }

  agregarRellamadoSeguimiento(rellamado: RellamadoRegistro): Observable<RellamadoRegistro[]> {
    return this.http.post<RellamadoRegistro[]>(
      `${this.SUPABASE_API_URL}/seguimiento_rellamados`,
      rellamado,
      { headers: this.construirHeadersConPrefer('return=representation') }
    );
  }
//#endregion
}
