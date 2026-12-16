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

export type FiltroTablero = 'todos' | 'nuevo' | 'cita' | 'rellamar' | 'cancelado';
export type VistaTablero = 'tablero' | 'agenda';
export type ModoCalendario = 'dia' | 'semana' | 'mes';

interface DraftCita {
  direccion: string;
  fecha: string;
  notas: string;
}

interface DraftRellamado {
  fecha: string;
  notas: string;
}

export interface CitaAgendaItem {
  id?: number | string;
  sesion: string;
  nombre: string;
  telefono: string;
  telefonoLimpio: string;
  folio: string;
  estadoEncuesta: EstadoSeguimiento;
  fechaCitaIso: string;
  fechaKey: string;
  horaTexto: string;
  timestamp: number;
  direccion: string;
  notas: string | null;
}

export interface DiaCalendario {
  fechaKey: string;
  numeroDia: number;
  esMesActual: boolean;
  esHoy: boolean;
  citas: CitaAgendaItem[];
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

  vistaActiva = signal<VistaTablero>('tablero');

  encuestas = signal<EncuestaTarjeta[]>([]);
  filtroActual = signal<FiltroTablero>('todos');
  accionActivaSesion = signal<Record<string, 'cita' | 'rellamar' | 'cancelado' | null>>({});

  // Modal de detalle
  sesionModalAbierta = signal<string | null>(null);

  paginaActual = signal(1);
  tamanoPagina = signal(9);

  private draftCitas: Record<string, DraftCita> = {};
  private draftRellamados: Record<string, DraftRellamado> = {};
  private draftMotivos: Record<string, string> = {};

  private formatearFechaLocalInput(fecha: Date): string {
    const year = fecha.getFullYear();
    const month = String(fecha.getMonth() + 1).padStart(2, '0');
    const day = String(fecha.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private formatearHoraLocal(fecha: Date): string {
    const hours = String(fecha.getHours()).padStart(2, '0');
    const minutes = String(fecha.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes}`;
  }

  private obtenerFechaInicialPorDefecto(): string {
    const fecha = new Date();
    fecha.setDate(fecha.getDate() - 5);
    return this.formatearFechaLocalInput(fecha);
  }

  private obtenerFechaFinalPorDefecto(): string {
    return this.formatearFechaLocalInput(new Date());
  }

  private esPantallaMovilInicial(): boolean {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 768;
  }

  fechaInicio = signal<string>(this.obtenerFechaInicialPorDefecto());
  fechaFin = signal<string>(this.obtenerFechaFinalPorDefecto());

  // Estado del calendario
  modoCalendario = signal<ModoCalendario>(this.esPantallaMovilInicial() ? 'dia' : 'mes');
  fechaReferenciaCalendario = signal<Date>(new Date());
  diaSeleccionadoAgenda = signal<string>(this.formatearFechaLocalInput(new Date()));

  readonly diasSemanaLabels = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

  encuestaModal = computed<EncuestaTarjeta | null>(() => {
    const sesion = this.sesionModalAbierta();
    if (!sesion) return null;
    return this.encuestas().find((e) => e.sesion === sesion) ?? null;
  });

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

  encuestasFiltradas = computed(() => {
    const filtro = this.filtroActual();
    const lista = this.encuestasPorFecha();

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
    const lista = this.encuestasPorFecha();
    return {
      todos: lista.length,
      nuevo: lista.filter((e) => e.estado === 'nuevo').length,
      cita: lista.filter((e) => e.estado === 'cita').length,
      rellamar: lista.filter((e) => e.estado === 'rellamar').length,
      cancelado: lista.filter((e) => e.estado === 'cancelado').length,
    };
  });

  todasLasCitasAgenda = computed<CitaAgendaItem[]>(() => {
    const resultado: CitaAgendaItem[] = [];

    for (const enc of this.encuestas()) {
      for (const cita of enc.citas) {
        if (!cita.fecha_cita) continue;
        const fechaObj = new Date(cita.fecha_cita);
        if (Number.isNaN(fechaObj.getTime())) continue;

        resultado.push({
          id: cita.id,
          sesion: enc.sesion,
          nombre: enc.nombre,
          telefono: enc.telefono,
          telefonoLimpio: enc.telefonoLimpio,
          folio: enc.folio,
          estadoEncuesta: enc.estado,
          fechaCitaIso: cita.fecha_cita,
          fechaKey: this.formatearFechaLocalInput(fechaObj),
          horaTexto: this.formatearHoraLocal(fechaObj),
          timestamp: fechaObj.getTime(),
          direccion: cita.direccion || enc.direccion || 'Sin dirección especificada',
          notas: cita.notas ?? null,
        });
      }
    }

    return resultado.sort((a, b) => a.timestamp - b.timestamp);
  });

  private construirMapaCitasPorDia(): Map<string, CitaAgendaItem[]> {
    const citasPorDia = new Map<string, CitaAgendaItem[]>();
    for (const c of this.todasLasCitasAgenda()) {
      const list = citasPorDia.get(c.fechaKey) ?? [];
      list.push(c);
      citasPorDia.set(c.fechaKey, list);
    }
    return citasPorDia;
  }

  tituloPeriodoCalendario = computed(() => {
    const modo = this.modoCalendario();
    const ref = this.fechaReferenciaCalendario();

    if (modo === 'dia') {
      const texto = ref.toLocaleDateString('es-MX', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
      return texto.charAt(0).toUpperCase() + texto.slice(1);
    }

    if (modo === 'semana') {
      const dias = this.diasSemanaActual();
      if (!dias.length) return '';
      const primero = new Date(`${dias[0].fechaKey}T12:00:00`);
      const ultimo = new Date(`${dias[6].fechaKey}T12:00:00`);
      const iniStr = primero.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
      const finStr = ultimo.toLocaleDateString('es-MX', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
      return `${iniStr} – ${finStr}`;
    }

    const texto = ref.toLocaleDateString('es-MX', { month: 'long', year: 'numeric' });
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  });

  diasSemanaActual = computed<DiaCalendario[]>(() => {
    const ref = this.fechaReferenciaCalendario();
    const hoyKey = this.formatearFechaLocalInput(new Date());
    const citasPorDia = this.construirMapaCitasPorDia();

    const offsetLunes = (ref.getDay() + 6) % 7;
    const lunes = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - offsetLunes);

    const dias: DiaCalendario[] = [];
    for (let i = 0; i < 7; i++) {
      const actual = new Date(lunes.getFullYear(), lunes.getMonth(), lunes.getDate() + i);
      const fechaKey = this.formatearFechaLocalInput(actual);
      dias.push({
        fechaKey,
        numeroDia: actual.getDate(),
        esMesActual: true,
        esHoy: fechaKey === hoyKey,
        citas: citasPorDia.get(fechaKey) ?? [],
      });
    }

    return dias;
  });

  diasCalendario = computed<DiaCalendario[]>(() => {
    const base = this.fechaReferenciaCalendario();
    const year = base.getFullYear();
    const month = base.getMonth();
    const hoyKey = this.formatearFechaLocalInput(new Date());
    const citasPorDia = this.construirMapaCitasPorDia();

    const primerDiaMes = new Date(year, month, 1);
    const offsetInicio = (primerDiaMes.getDay() + 6) % 7;
    const inicioGrid = new Date(year, month, 1 - offsetInicio);

    const dias: DiaCalendario[] = [];
    for (let i = 0; i < 42; i++) {
      const actual = new Date(
        inicioGrid.getFullYear(),
        inicioGrid.getMonth(),
        inicioGrid.getDate() + i
      );
      const fechaKey = this.formatearFechaLocalInput(actual);
      dias.push({
        fechaKey,
        numeroDia: actual.getDate(),
        esMesActual: actual.getMonth() === month,
        esHoy: fechaKey === hoyKey,
        citas: citasPorDia.get(fechaKey) ?? [],
      });
    }

    return dias;
  });

  citasPeriodoDia = computed<CitaAgendaItem[]>(() => {
    const key = this.formatearFechaLocalInput(this.fechaReferenciaCalendario());
    return this.todasLasCitasAgenda().filter((c) => c.fechaKey === key);
  });

  citasDiaSeleccionado = computed<CitaAgendaItem[]>(() => {
    const dia = this.diaSeleccionadoAgenda();
    return this.todasLasCitasAgenda().filter((c) => c.fechaKey === dia);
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

  cambiarVista(vista: VistaTablero): void {
    this.vistaActiva.set(vista);
  }

  cambiarModoCalendario(modo: ModoCalendario): void {
    this.modoCalendario.set(modo);
    this.diaSeleccionadoAgenda.set(this.formatearFechaLocalInput(this.fechaReferenciaCalendario()));
  }

  navegarPeriodoCalendario(direccion: -1 | 1): void {
    const modo = this.modoCalendario();
    const ref = this.fechaReferenciaCalendario();

    let nuevaFecha: Date;
    if (modo === 'dia') {
      nuevaFecha = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() + direccion);
    } else if (modo === 'semana') {
      nuevaFecha = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() + direccion * 7);
    } else {
      nuevaFecha = new Date(ref.getFullYear(), ref.getMonth() + direccion, 1);
    }

    this.fechaReferenciaCalendario.set(nuevaFecha);
    this.diaSeleccionadoAgenda.set(this.formatearFechaLocalInput(nuevaFecha));
  }

  irAHoyCalendario(): void {
    const hoy = new Date();
    this.fechaReferenciaCalendario.set(hoy);
    this.diaSeleccionadoAgenda.set(this.formatearFechaLocalInput(hoy));
  }

  seleccionarDiaAgenda(fechaKey: string): void {
    this.diaSeleccionadoAgenda.set(fechaKey);
    this.fechaReferenciaCalendario.set(new Date(`${fechaKey}T12:00:00`));
  }

  abrirModalDetalle(item: EncuestaTarjeta): void {
    this.errorMensaje.set(null);
    this.prepararDrafts(item);
    this.sesionModalAbierta.set(item.sesion);
  }

  cerrarModalDetalle(): void {
    this.sesionModalAbierta.set(null);
  }

  irADetalleCita(sesion: string): void {
    const tarjeta = this.encuestas().find((e) => e.sesion === sesion);
    if (!tarjeta) return;
    this.abrirModalDetalle(tarjeta);
  }

  cambiarFiltro(filtro: FiltroTablero): void {
    this.filtroActual.set(filtro);
    this.paginaActual.set(1);
  }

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

  cambiarPagina(nuevaPagina: number): void {
    if (nuevaPagina >= 1 && nuevaPagina <= this.totalPaginas()) {
      this.paginaActual.set(nuevaPagina);
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }

  abrirPanelAccion(sesion: string, tipo: 'cita' | 'rellamar' | 'cancelado', event: Event): void {
    event.stopPropagation();

    const actual = this.accionActivaSesion();
    this.accionActivaSesion.set({
      ...actual,
      [sesion]: actual[sesion] === tipo ? null : tipo,
    });

    const tarjeta = this.encuestas().find((e) => e.sesion === sesion);
    if (tarjeta) {
      this.prepararDrafts(tarjeta);
    }

    this.sesionModalAbierta.set(sesion);
  }

  private prepararDrafts(tarjeta: EncuestaTarjeta): void {
    if (!this.draftCitas[tarjeta.sesion]) {
      this.draftCitas[tarjeta.sesion] = {
        direccion: tarjeta.direccion || '',
        fecha: '',
        notas: '',
      };
    }
    if (!this.draftRellamados[tarjeta.sesion]) {
      this.draftRellamados[tarjeta.sesion] = { fecha: '', notas: '' };
    }
    if (this.draftMotivos[tarjeta.sesion] === undefined) {
      this.draftMotivos[tarjeta.sesion] = tarjeta.motivoCancelacion || '';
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
}