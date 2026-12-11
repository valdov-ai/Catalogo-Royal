import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import {
  CitaRegistro,
  EncuestaTarjeta,
  EstadoSeguimiento,
  RegistroSupabaseService,
  RellamadoRegistro,
  RespuestaDbRow,
} from '../../services/registro-supabase.service';
import { AuthService } from '../../services/auth.service';

export type FiltroTablero = 'todos' | 'nuevo' | 'cita' | 'rellamar' |'cancelado';

interface DraftCita {
  direccion: string;
  fecha: string;
  notas: string;
}

interface DraftRellamado {
  fecha: string;
  notas: string;
}

@Component({
  selector: 'app-tablero-encuestas',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './tablero-encuestas.component.html',
  styleUrl: './tablero-encuestas.component.scss',
})
export class TableroEncuestasComponent implements OnInit {
  private readonly supabase = inject(RegistroSupabaseService);
  private readonly auth = inject(AuthService);

  cargando = signal(true);
  guardandoAccion = signal<string | null>(null);
  errorMensaje = signal<string | null>(null);

  encuestas = signal<EncuestaTarjeta[]>([]);
  filtroActual = signal<FiltroTablero>('todos');
  expandidaSesion = signal<string | null>(null);
  accionActivaSesion = signal<Record<string, 'cita' | 'rellamar' | 'cancelado' | null>>({});

  paginaActual = signal(1);
  tamanoPagina = signal(9);

  private draftCitas: Record<string, DraftCita> = {};
  private draftRellamados: Record<string, DraftRellamado> = {};
  private draftMotivos: Record<string, string> = {};

  encuestasFiltradas = computed(() => {
    const filtro = this.filtroActual();
    const lista = this.encuestasPorFecha();
    //const lista = this.encuestas();

    if (filtro === 'todos') {
      return lista;
    }
    return lista.filter((item) => item.estado === filtro);
  });

  totalPaginas = computed(() => {
    const total = this.encuestasFiltradas().length;
    return Math.max(1, Math.ceil(total / this.tamanoPagina()));
  });

  encuestasPaginadas = computed(() => {
    const pagina = Math.min(this.paginaActual(), this.totalPaginas());
    const size = this.tamanoPagina();
    const inicio = (pagina - 1) * size;
    return this.encuestasFiltradas().slice(inicio, inicio + size);
  });

  contadores = computed(() => {
    //const lista = this.encuestas();
    const lista = this.encuestasPorFecha();
    return {
      todos: lista.length,
      nuevo: lista.filter((e) => e.estado === 'nuevo').length,
      cita: lista.filter((e) => e.estado === 'cita').length,
      rellamar: lista.filter((e) => e.estado === 'rellamar').length,
      cancelado: lista.filter((e) => e.estado === 'cancelado').length,
    };
  });

  ngOnInit(): void {
    this.cargarTablero();
  }

  cargarTablero(): void {
    this.cargando.set(true);
    this.errorMensaje.set(null);

    forkJoin({
      respuestas: this.supabase.obtenerRespuestasRaw(),
      seguimientos: this.supabase.obtenerSeguimientos(),
      citas: this.supabase.obtenerCitasSeguimiento(),
      rellamados: this.supabase.obtenerRellamadosSeguimiento(),
    }).subscribe({
      next: ({ respuestas, seguimientos, citas, rellamados }) => {
        const construidas = this.agruparEncuestas(respuestas, seguimientos, citas, rellamados);
        this.encuestas.set(construidas);
        this.cargando.set(false);
      },
      error: (err) => {
        console.error('Error cargando tablero:', err);
        this.errorMensaje.set('No se pudieron cargar las encuestas desde Supabase.');
        this.cargando.set(false);
      },
    });
  }

  cambiarFiltro(filtro: FiltroTablero): void {
    this.filtroActual.set(filtro);
    this.paginaActual.set(1);
  }

  cambiarPagina(nuevaPagina: number): void {
    if (nuevaPagina >= 1 && nuevaPagina <= this.totalPaginas()) {
      this.paginaActual.set(nuevaPagina);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  toggleExpandir(item: EncuestaTarjeta): void {
    const actual = this.expandidaSesion();
    const siguiente = actual === item.sesion ? null : item.sesion;
    this.expandidaSesion.set(siguiente);

    if (siguiente && !this.draftCitas[item.sesion]) {
      this.draftCitas[item.sesion] = {
        direccion: item.direccion || '',
        fecha: '',
        notas: '',
      };
    }
    if (siguiente && !this.draftRellamados[item.sesion]) {
      this.draftRellamados[item.sesion] = { fecha: '', notas: '' };
    }
    if (siguiente && this.draftMotivos[item.sesion] === undefined) {
      this.draftMotivos[item.sesion] = item.motivoCancelacion || '';
    }
  }

  abrirPanelAccion(sesion: string, tipo: 'cita' | 'rellamar' | 'cancelado', event: Event): void {
    event.stopPropagation();
    if (this.expandidaSesion() !== sesion) {
      this.expandidaSesion.set(sesion);
    }

    const actual = this.accionActivaSesion();
    this.accionActivaSesion.set({
      ...actual,
      [sesion]: actual[sesion] === tipo ? null : tipo,
    });

    const tarjeta = this.encuestas().find((e) => e.sesion === sesion);
    if (tipo === 'cita' && !this.draftCitas[sesion]) {
      this.draftCitas[sesion] = {
        direccion: tarjeta?.direccion || '',
        fecha: '',
        notas: '',
      };
    }
    if (tipo === 'rellamar' && !this.draftRellamados[sesion]) {
      this.draftRellamados[sesion] = { fecha: '', notas: '' };
    }
    if (tipo === 'cancelado' && this.draftMotivos[sesion] === undefined) {
      this.draftMotivos[sesion] = tarjeta?.motivoCancelacion || '';
    }
  }

  getDraftCita(sesion: string, direccionBase = ''): DraftCita {
    if (!this.draftCitas[sesion]) {
      this.draftCitas[sesion] = { direccion: direccionBase, fecha: '', notas: '' };
    }
    return this.draftCitas[sesion];
  }

  getDraftRellamado(sesion: string): DraftRellamado {
    if (!this.draftRellamados[sesion]) {
      this.draftRellamados[sesion] = { fecha: '', notas: '' };
    }
    return this.draftRellamados[sesion];
  }

  getDraftMotivo(sesion: string, actual = ''): string {
    if (this.draftMotivos[sesion] === undefined) {
      this.draftMotivos[sesion] = actual;
    }
    return this.draftMotivos[sesion];
  }

  setDraftMotivo(sesion: string, valor: string): void {
    this.draftMotivos[sesion] = valor;
  }

  guardarCita(item: EncuestaTarjeta): void {
    const draft = this.getDraftCita(item.sesion, item.direccion);
    if (!draft.direccion.trim() || !draft.fecha) {
      this.errorMensaje.set('Captura la dirección y la fecha/hora de la cita.');
      return;
    }

    this.errorMensaje.set(null);
    this.guardandoAccion.set(item.sesion);

    const usuario = this.obtenerNombreUsuario();
    const citaPayload: CitaRegistro = {
      identificador_sesion: item.sesion,
      direccion: draft.direccion.trim(),
      fecha_cita: new Date(draft.fecha).toISOString(),
      notas: draft.notas.trim() || null,
      creado_por: usuario,
    };

    forkJoin({
      citaInsertada: this.supabase.agregarCitaSeguimiento(citaPayload),
      estadoActualizado: this.supabase.upsertEstadoSeguimiento({
        identificador_sesion: item.sesion,
        estado: 'cita',
        motivo_cancelacion: null,
        actualizado_por: usuario,
      }),
    }).subscribe({
      next: ({ citaInsertada }) => {
        const rawCita = citaInsertada?.[0];
        const nuevaCita: CitaRegistro = {
          id: rawCita?.id ?? Date.now(),
          identificador_sesion: rawCita?.identificador_sesion ?? citaPayload.identificador_sesion,
          direccion: rawCita?.direccion ?? citaPayload.direccion,
          fecha_cita: rawCita?.fecha_cita ?? citaPayload.fecha_cita,
          notas: rawCita?.notas ?? citaPayload.notas,
          creado_por: rawCita?.creado_por ?? citaPayload.creado_por,
        };

        this.actualizarTarjetaLocal(item.sesion, (t) => ({
          ...t,
          estado: 'cita',
          motivoCancelacion: '',
          citas: [nuevaCita, ...t.citas],
        }));
        this.draftCitas[item.sesion] = { direccion: item.direccion, fecha: '', notas: '' };
        this.guardandoAccion.set(null);
      },
      error: (err) => {
        console.error('Error guardando cita:', err);
        this.errorMensaje.set('No se pudo registrar la cita.');
        this.guardandoAccion.set(null);
      },
    });
  }

  guardarRellamado(item: EncuestaTarjeta): void {
    const draft = this.getDraftRellamado(item.sesion);
    if (!draft.fecha) {
      this.errorMensaje.set('Selecciona la fecha y hora probable de rellamado.');
      return;
    }

    this.errorMensaje.set(null);
    this.guardandoAccion.set(item.sesion);

    const usuario = this.obtenerNombreUsuario();
    const rellamadoPayload: RellamadoRegistro = {
      identificador_sesion: item.sesion,
      fecha_rellamado: new Date(draft.fecha).toISOString(),
      notas: draft.notas.trim() || null,
      creado_por: usuario,
    };

    forkJoin({
      rellamadoInsertado: this.supabase.agregarRellamadoSeguimiento(rellamadoPayload),
      estadoActualizado: this.supabase.upsertEstadoSeguimiento({
        identificador_sesion: item.sesion,
        estado: 'rellamar',
        actualizado_por: usuario,
      }),
    }).subscribe({
      next: ({ rellamadoInsertado }) => {
        const rawRellamado = rellamadoInsertado?.[0];
        const nuevoRellamado: RellamadoRegistro = {
          id: rawRellamado?.id ?? Date.now(),
          identificador_sesion:
            rawRellamado?.identificador_sesion ?? rellamadoPayload.identificador_sesion,
          fecha_rellamado: rawRellamado?.fecha_rellamado ?? rellamadoPayload.fecha_rellamado,
          notas: rawRellamado?.notas ?? rellamadoPayload.notas,
          creado_por: rawRellamado?.creado_por ?? rellamadoPayload.creado_por,
        };

        this.actualizarTarjetaLocal(item.sesion, (t) => ({
          ...t,
          estado: 'rellamar',
          rellamados: [nuevoRellamado, ...t.rellamados],
        }));
        this.draftRellamados[item.sesion] = { fecha: '', notas: '' };
        this.guardandoAccion.set(null);
      },
      error: (err) => {
        console.error('Error guardando rellamado:', err);
        this.errorMensaje.set('No se pudo registrar el rellamado.');
        this.guardandoAccion.set(null);
      },
    });
  }

  guardarCancelacion(item: EncuestaTarjeta): void {
    const motivo = this.getDraftMotivo(item.sesion, item.motivoCancelacion).trim();
    if (!motivo) {
      this.errorMensaje.set('Escribe el motivo de cancelación o descarte.');
      return;
    }

    this.errorMensaje.set(null);
    this.guardandoAccion.set(item.sesion);

    const usuario = this.obtenerNombreUsuario();
    this.supabase
      .upsertEstadoSeguimiento({
        identificador_sesion: item.sesion,
        estado: 'cancelado',
        motivo_cancelacion: motivo,
        actualizado_por: usuario,
      })
      .subscribe({
        next: () => {
          this.actualizarTarjetaLocal(item.sesion, (t) => ({
            ...t,
            estado: 'cancelado',
            motivoCancelacion: motivo,
          }));
          this.guardandoAccion.set(null);
        },
        error: (err) => {
          console.error('Error descartando encuesta:', err);
          this.errorMensaje.set('No se pudo guardar el motivo de cancelación.');
          this.guardandoAccion.set(null);
        },
      });
  }

  private actualizarTarjetaLocal(
    sesion: string,
    transformador: (actual: EncuestaTarjeta) => EncuestaTarjeta
  ): void {
    this.encuestas.set(
      this.encuestas().map((item) => (item.sesion === sesion ? transformador(item) : item))
    );
  }

  private obtenerNombreUsuario(): string {
    const user: any = this.auth.currentUser?.();
    return String(user?.nombre ?? user?.email ?? 'Encuestador').trim();
  }

  private agruparEncuestas(
    respuestas: RespuestaDbRow[],
    seguimientos: {
      identificador_sesion: string;
      estado: EstadoSeguimiento;
      motivo_cancelacion: string | null;
    }[],
    citas: CitaRegistro[],
    rellamados: RellamadoRegistro[]
  ): EncuestaTarjeta[] {
    const porSesion = new Map<string, RespuestaDbRow[]>();
    for (const fila of respuestas) {
      const arr = porSesion.get(fila.identificador_sesion) ?? [];
      arr.push(fila);
      porSesion.set(fila.identificador_sesion, arr);
    }

    const mapaSeg = new Map(seguimientos.map((s) => [s.identificador_sesion, s]));
    const mapaCitas = new Map<string, CitaRegistro[]>();
    for (const c of citas) {
      const list = mapaCitas.get(c.identificador_sesion) ?? [];
      list.push(c);
      mapaCitas.set(c.identificador_sesion, list);
    }

    const mapaRellamados = new Map<string, RellamadoRegistro[]>();
    for (const r of rellamados) {
      const list = mapaRellamados.get(r.identificador_sesion) ?? [];
      list.push(r);
      mapaRellamados.set(r.identificador_sesion, list);
    }

    const resultado: EncuestaTarjeta[] = [];

    for (const [sesion, filas] of porSesion.entries()) {
      const porPregunta = new Map<number, string>();
      let maxFecha = '';

      for (const f of filas) {
        porPregunta.set(f.pregunta_id, f.valor ?? '');
        if (!maxFecha || f.created_at > maxFecha) {
          maxFecha = f.created_at;
        }
      }

      const telefonoRaw = porPregunta.get(2) ?? '';
      const telefonoLimpio = telefonoRaw.replace(/\D+/g, '');
      const seg = mapaSeg.get(sesion);

      resultado.push({
        sesion,
        fechaCreacion: maxFecha,
        nombre: porPregunta.get(1) ?? 'Sin nombre',
        telefono: telefonoRaw || 'Sin teléfono',
        telefonoLimpio,
        direccion: porPregunta.get(3) ?? '',
        horarioLlamada: porPregunta.get(4) ?? '',
        gustaCocinar: porPregunta.get(5) ?? '',
        personasCocina: porPregunta.get(6) ?? '',
        utensilios: porPregunta.get(7) ?? '',
        inversionSemanal: porPregunta.get(8) ?? '',
        ocupacion: porPregunta.get(9) ?? '',
        actitud: porPregunta.get(10) ?? '',
        clasificacion: porPregunta.get(11) ?? '',
        encuestador: porPregunta.get(12) ?? '',
        lugar: porPregunta.get(13) ?? '',
        folio: porPregunta.get(14) || sesion,
        estado: seg?.estado ?? 'nuevo',
        motivoCancelacion: seg?.motivo_cancelacion ?? '',
        citas: mapaCitas.get(sesion) ?? [],
        rellamados: mapaRellamados.get(sesion) ?? [],
      });
    }

    return resultado.sort((a, b) => b.fechaCreacion.localeCompare(a.fechaCreacion));
  }

  private formatearFechaLocalInput(fecha: Date): string {
    const year = fecha.getFullYear();
    const month = String(fecha.getMonth() + 1).padStart(2, '0');
    const day = String(fecha.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private obtenerFechaInicialPorDefecto(): string {
    const fecha = new Date();
    fecha.setDate(fecha.getDate() - 5);
    return this.formatearFechaLocalInput(fecha);
  }

  private obtenerFechaFinalPorDefecto(): string {
    return this.formatearFechaLocalInput(new Date());
  }

  fechaInicio = signal<string>(this.obtenerFechaInicialPorDefecto());
  fechaFin = signal<string>(this.obtenerFechaFinalPorDefecto());

  encuestasPorFecha = computed(() => {
    const inicio = this.fechaInicio();
    const fin = this.fechaFin();
    const lista = this.encuestas();

    if (!inicio && !fin) {
      return lista;
    }

    const desdeMs = inicio ? new Date(`${inicio}T00:00:00`).getTime() : Number.NEGATIVE_INFINITY;
    const hastaMs = fin ? new Date(`${fin}T23:59:59.999`).getTime() : Number.POSITIVE_INFINITY;

    return lista.filter((item) => {
      if (!item.fechaCreacion) return false;
      const fechaItemMs = new Date(item.fechaCreacion).getTime();
      if (Number.isNaN(fechaItemMs)) return false;
      return fechaItemMs >= desdeMs && fechaItemMs <= hastaMs;
    });
  });

  cambiarFechaInicio(valor: string): void {
    this.fechaInicio.set(valor);
    if (valor && this.fechaFin() && valor > this.fechaFin()) {
      this.fechaFin.set(valor);
    }
    this.paginaActual.set(1);
  }

  cambiarFechaFin(valor: string): void {
    this.fechaFin.set(valor);
    if (valor && this.fechaInicio() && valor < this.fechaInicio()) {
      this.fechaInicio.set(valor);
    }
    this.paginaActual.set(1);
  }

  restablecerFechas(): void {
    this.fechaInicio.set(this.obtenerFechaInicialPorDefecto());
    this.fechaFin.set(this.obtenerFechaFinalPorDefecto());
    this.paginaActual.set(1);
  }

}