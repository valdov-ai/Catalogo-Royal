import { Component, OnInit, ElementRef, ViewChild, inject, signal } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RegistroSupabaseService } from '../../services/registro-supabase.service';
import { AuthService } from '../../services/auth.service';
import { Router } from '@angular/router';
import { CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';

export interface PreguntaConfig {
  id: string;
  controlName: string;
  titulo: string;
}

export interface OpcionItem {
  id: string;
  etiqueta: string;
  icono?: 'feliz' | 'neutral' | 'triste';
}

@Component({
  selector: 'app-encuesta',
  standalone: true,
  imports: [ReactiveFormsModule, DragDropModule],
  templateUrl: './encuesta.component.html',
  styleUrl: './encuesta.component.scss',
})
export class EncuestaComponent implements OnInit {
  private readonly supabase = inject(RegistroSupabaseService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private fb = inject(FormBuilder);

  private readonly preguntasBase: PreguntaConfig[] = [
    { id: 'p-lugar', controlName: 'lugar', titulo: 'Lugar' },
    { id: 'p-gustaCocinar', controlName: 'gustaCocinar', titulo: 'Le gusta cocinar' },
    { id: 'p-personasCocina', controlName: 'personasCocina', titulo: 'Personas en cocina' },
    { id: 'p-utensilios', controlName: 'utensilios', titulo: 'Utensilios' },
    { id: 'p-inversionSemanal', controlName: 'inversionSemanal', titulo: 'Inversión semanal' },
    { id: 'p-ocupacion', controlName: 'ocupacion', titulo: 'Ocupación' },
    { id: 'p-nombre', controlName: 'nombre', titulo: 'Nombre' },
    { id: 'p-direccion', controlName: 'direccion', titulo: 'Dirección' },
    { id: 'p-telefono', controlName: 'telefono', titulo: 'Teléfono' },
    { id: 'p-horarioLlamada', controlName: 'horarioLlamada', titulo: 'Horario de llamada' },
    { id: 'p-actitud', controlName: 'actitud', titulo: 'Actitud' },
    { id: 'p-clasificacion', controlName: 'clasificacion', titulo: 'Clasificación' },
  ];

  ordenPreguntas = signal<PreguntaConfig[]>([...this.preguntasBase]);
  usuarioActual = this.auth.currentUser;
  guardadoExitoso = signal(false);
  errorGuardado = signal(false);
  enviando = signal(false);
  ultimoFolio = signal<number>(0);

  @ViewChild('primerCampo') primerCampo?: ElementRef<HTMLInputElement>;

  async ngOnInit(): Promise<void> {
    let user = this.auth.currentUser();

    if (!user && typeof (this.auth as any).cargarUsuarioActual === 'function') {
      user = await (this.auth as any).cargarUsuarioActual();
    }

    if (!user) {
      await this.router.navigate(['/login']);
      return;
    }

    this.cargarOrdenGuardado();
  }

  irAlInicio(): void {
    const elemento = this.primerCampo?.nativeElement;
    if (!elemento) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    elemento.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => {
      elemento.focus({ preventScroll: true });
    }, 150);
  }

  readonly opcionesGustaCocinar: OpcionItem[] = [
    { id: 'si', etiqueta: 'Sí' },
    { id: 'no', etiqueta: 'No' },
  ];

  readonly opcionesPersonas: OpcionItem[] = [
    { id: '1', etiqueta: '1' },
    { id: '2', etiqueta: '2' },
    { id: '3', etiqueta: '3' },
    { id: '4', etiqueta: '4' },
    { id: 'mas-de-4', etiqueta: 'Más de 4' },
  ];

  readonly opcionesLlamada: OpcionItem[] = [
    { id: 'mañana', etiqueta: 'Por la Mañana' },
    { id: 'medio-dia', etiqueta: 'A Medio Día' },
    { id: 'tarde', etiqueta: 'Por la Tarde' },
    { id: 'libre', etiqueta: 'Horario Libre' },
  ];

  readonly opcionesUtensilios: OpcionItem[] = [
    { id: 'barro', etiqueta: 'Barro' },
    { id: 'vidrio', etiqueta: 'Vidrio' },
    { id: 'aluminio', etiqueta: 'Aluminio' },
    { id: 'teflon', etiqueta: 'Teflón' },
    { id: 'ceramica', etiqueta: 'Ceramica' },
    { id: 'peltre', etiqueta: 'Peltre' },
    { id: 'acero-inoxidable', etiqueta: 'Acero Inoxidable' },
  ];

  readonly opcionesInversion: OpcionItem[] = [
    { id: '500-1000', etiqueta: '$500 - $1,000' },
    { id: '1000-1500', etiqueta: '$1,000 - $1,500' },
    { id: '1500-2500', etiqueta: '$1,500 - $2,500' },
    { id: 'mas-2500', etiqueta: 'Más de $2,500' },
  ];

  readonly opcionesOcupacion: OpcionItem[] = [
    { id: 'comerciante', etiqueta: 'Comerciante' },
    { id: 'empleado', etiqueta: 'Empleado' },
    { id: 'empresario', etiqueta: 'Empresario' },
    { id: 'gobierno', etiqueta: 'Gobierno' },
    { id: 'negocio', etiqueta: 'Negocio' },
    { id: 'jubilado', etiqueta: 'Jubilado' },
    { id: 'hogar', etiqueta: 'Hogar' },
  ];

  readonly opcionesActitud: OpcionItem[] = [
    { id: 'positiva', etiqueta: 'Positiva', icono: 'feliz' },
    { id: 'neutral', etiqueta: 'Neutral', icono: 'neutral' },
    { id: 'negativa', etiqueta: 'Negativa', icono: 'triste' },
  ];

  readonly opcionesClasificacion: OpcionItem[] = [
    { id: '+', etiqueta: '+' },
    { id: '-', etiqueta: '-' },
    { id: 'x', etiqueta: 'x' },
  ];

  soloNumeros(event: Event, campo: 'folio' | 'telefono'): void {
    const input = event.target as HTMLInputElement;
    const valorLimpio = input.value.replace(/\D+/g, '');

    if (input.value !== valorLimpio) {
      input.value = valorLimpio;
    }

    this.form.get(campo)?.setValue(valorLimpio, { emitEvent: false });
  }

  utensiliosSeleccionados = signal<string[]>([]);
  ocupacionSeleccionada = signal<string[]>([]);

  form: FormGroup = this.fb.group({
    folio: ['', [Validators.required, Validators.pattern(/^[0-9]+$/)]],
    lugar: ['', Validators.required],
    gustaCocinar: ['', Validators.required],
    personasCocina: ['', Validators.required],
    utensilios: [[], Validators.required],
    inversionSemanal: ['', Validators.required],
    ocupacion: [[], Validators.required],
    nombre: ['', [Validators.required, Validators.minLength(3)]],
    direccion: ['', Validators.required],
    telefono: ['', [Validators.required, Validators.pattern(/^[0-9]{10}$/)]],
    horarioLlamada: ['', Validators.required],
    actitud: ['', Validators.required],
    clasificacion: ['', Validators.required],
  });

  seleccionarRadio(campo: string, valor: string): void {
    this.form.get(campo)?.setValue(valor);
    this.form.get(campo)?.markAsTouched();
  }

  toggleMultiple(campo: 'utensilios' | 'ocupacion', id: string): void {
    const estadoSignal =
      campo === 'utensilios' ? this.utensiliosSeleccionados : this.ocupacionSeleccionada;

    const actuales = estadoSignal();
    const actualizados = actuales.includes(id)
      ? actuales.filter((item) => item !== id)
      : [...actuales, id];

    estadoSignal.set(actualizados);
    this.form.get(campo)?.setValue(actualizados);
    this.form.get(campo)?.markAsTouched();
  }

  estaSeleccionado(campo: 'utensilios' | 'ocupacion', id: string): boolean {
    const lista =
      campo === 'utensilios' ? this.utensiliosSeleccionados() : this.ocupacionSeleccionada();
    return lista.includes(id);
  }

  onSubmit(): void {
    this.errorGuardado.set(false);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const identificadorSesion: string = crypto.randomUUID();

    const user = this.usuarioActual();
    const folio: string = this.form.get('folio')?.value ?? '';
    const lugar: string = this.form.get('lugar')?.value ?? '';
    const encuestador: string = String(user?.nombre ?? '').trim();
    const gustaCocinar: string = this.obtenerValorRadio('gustaCocinar');
    const personasCocina: string = this.obtenerValorRadio('personasCocina');
    const utensilios: string = this.obtenerSeleccionMultipleTexto('utensilios');
    const inversionSemanal: string = this.obtenerValorRadio('inversionSemanal');
    const ocupacion: string = this.obtenerSeleccionMultipleTexto('ocupacion');
    const nombre: string = this.form.get('nombre')?.value ?? '';
    const direccion: string = this.form.get('direccion')?.value ?? '';
    const telefono: string = this.form.get('telefono')?.value ?? '';
    const horarioLlamada: string = this.form.get('horarioLlamada')?.value ?? '';
    const actitud: string = this.obtenerValorRadio('actitud');
    const clasificacion: string = this.obtenerValorRadio('clasificacion');

    const respuestas = [
      { pregunta_id: 1, valor: nombre.toUpperCase(), identificador_sesion: identificadorSesion },
      { pregunta_id: 2, valor: telefono, identificador_sesion: identificadorSesion },
      { pregunta_id: 3, valor: direccion.toUpperCase(), identificador_sesion: identificadorSesion },
      { pregunta_id: 4, valor: horarioLlamada.toUpperCase(), identificador_sesion: identificadorSesion },
      { pregunta_id: 5, valor: gustaCocinar.toUpperCase(), identificador_sesion: identificadorSesion },
      { pregunta_id: 6, valor: personasCocina.toUpperCase(), identificador_sesion: identificadorSesion },
      { pregunta_id: 7, valor: utensilios.toUpperCase(), identificador_sesion: identificadorSesion },
      { pregunta_id: 8, valor: inversionSemanal.toUpperCase(), identificador_sesion: identificadorSesion },
      { pregunta_id: 9, valor: ocupacion.toUpperCase(), identificador_sesion: identificadorSesion },
      { pregunta_id: 10, valor: actitud.toUpperCase(), identificador_sesion: identificadorSesion },
      { pregunta_id: 11, valor: clasificacion, identificador_sesion: identificadorSesion },
      { pregunta_id: 12, valor: encuestador, identificador_sesion: identificadorSesion },
      { pregunta_id: 13, valor: lugar.toUpperCase(), identificador_sesion: identificadorSesion },
      { pregunta_id: 14, valor: folio, identificador_sesion: identificadorSesion },
    ];

    this.enviando.set(true);

    this.supabase.guardarEncuestaCompleta(respuestas).subscribe({
      next: (ok) => {
        this.enviando.set(false);
        if (ok) {
          this.guardadoExitoso.set(true);
        } else {
          this.errorGuardado.set(true);
        }
      },
      error: (err) => {
        this.enviando.set(false);
        this.errorGuardado.set(true);
        console.error('Error al guardar encuesta:', err);
      },
    });
  }

  obtenerSeleccionMultipleTexto(
    campo: 'utensilios' | 'ocupacion',
    usarEtiqueta = true,
    separador = ', '
  ): string {
    const ids: string[] = this.form.get(campo)?.value ?? [];
    if (!ids.length) {
      return '';
    }

    if (!usarEtiqueta) {
      return ids.join(separador);
    }

    const catalogo =
      campo === 'utensilios' ? this.opcionesUtensilios : this.opcionesOcupacion;

    return ids
      .map((id) => catalogo.find((item) => item.id === id)?.etiqueta ?? id)
      .join(separador);
  }

  obtenerValorRadio(campo: string): string {
    return this.form.get(campo)?.value ?? '';
  }

  cerrarModalExito(limpiarYAvanzarFolio = true): void {
    this.guardadoExitoso.set(false);

    if (limpiarYAvanzarFolio) {
      const folioActual = Number(this.form.get('folio')?.value) || this.ultimoFolio();
      this.ultimoFolio.set(Math.max(this.ultimoFolio(), folioActual));
      this.limpiarFormulario();
      this.asignarSiguienteFolio();
    }
    this.irAlInicio();
  }

  limpiarFormulario(resetearEnvio = false): void {
    const lugarActual = this.form.get('lugar')?.value ?? '';
    this.form.reset({
      folio: '',
      lugar: lugarActual,
      gustaCocinar: '',
      personasCocina: '',
      utensilios: [],
      inversionSemanal: '',
      ocupacion: [],
      nombre: '',
      direccion: '',
      telefono: '',
      horarioLlamada: '',
      actitud: '',
      clasificacion: '',
    });

    this.utensiliosSeleccionados.set([]);
    this.ocupacionSeleccionada.set([]);
    this.form.markAsPristine();
    this.form.markAsUntouched();

    if (resetearEnvio) {
      this.guardadoExitoso.set(false);
      this.errorGuardado.set(false);
    }
  }

limpiarRespuestas(resetearEnvio = false): void {
    const sFolio = this.form.get('folio')?.value ?? '';
    const lugarActual = this.form.get('lugar')?.value ?? '';
    this.form.reset({
      folio: sFolio,
      lugar: lugarActual,
      gustaCocinar: '',
      personasCocina: '',
      utensilios: [],
      inversionSemanal: '',
      ocupacion: [],
      nombre: '',
      direccion: '',
      telefono: '',
      horarioLlamada: '',
      actitud: '',
      clasificacion: '',
    });

    this.utensiliosSeleccionados.set([]);
    this.ocupacionSeleccionada.set([]);
    this.form.markAsPristine();
    this.form.markAsUntouched();

    if (resetearEnvio) {
      this.guardadoExitoso.set(false);
      this.errorGuardado.set(false);
    }
  }

  siguienteFolio(longitud = 0): string {
    const next = this.ultimoFolio() + 1;
    return longitud > 0 ? String(next).padStart(longitud, '0') : String(next);
  }

  asignarSiguienteFolio(longitud = 0): void {
    this.form.get('folio')?.setValue(this.siguienteFolio(longitud));
    this.form.get('folio')?.markAsTouched();
  }

  private obtenerClaveOrden(): string | null {
    const user = this.usuarioActual();
    const userId = user?.id ?? user?.email;
    return userId ? `encuesta_orden_v1_${userId}` : null;
  }

  cargarOrdenGuardado(): void {
    const clave = this.obtenerClaveOrden();
    if (!clave) {
      this.ordenPreguntas.set([...this.preguntasBase]);
      return;
    }

    try {
      const raw = localStorage.getItem(clave);
      if (!raw) {
        this.ordenPreguntas.set([...this.preguntasBase]);
        return;
      }

      const idsGuardados: string[] = JSON.parse(raw);
      const mapa = new Map(this.preguntasBase.map((p) => [p.id, p]));
      const ordenadas: PreguntaConfig[] = [];

      for (const id of idsGuardados) {
        const item = mapa.get(id);
        if (item) {
          ordenadas.push(item);
          mapa.delete(id);
        }
      }

      for (const restante of mapa.values()) {
        ordenadas.push(restante);
      }

      this.ordenPreguntas.set(ordenadas);
    } catch {
      this.ordenPreguntas.set([...this.preguntasBase]);
    }
  }

  soltarPregunta(event: CdkDragDrop<PreguntaConfig[]>): void {
    if (event.previousIndex === event.currentIndex) {
      return;
    }

    const copia = [...this.ordenPreguntas()];
    moveItemInArray(copia, event.previousIndex, event.currentIndex);
    this.ordenPreguntas.set(copia);

    const clave = this.obtenerClaveOrden();
    if (clave) {
      localStorage.setItem(clave, JSON.stringify(copia.map((p) => p.id)));
    }
  }

  restablecerOrden(): void {
    this.ordenPreguntas.set([...this.preguntasBase]);
    const clave = this.obtenerClaveOrden();
    if (clave) {
      localStorage.removeItem(clave);
    }
  }
}