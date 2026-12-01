import { Component, OnInit, ElementRef, ViewChild, inject, signal } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RegistroSupabaseService } from '../../services/registro-supabase.service';
import { AuthService } from '../../services/auth.service';
import { Router } from '@angular/router';

interface Respuestas {
  pregunta_id: string;
  valor: string;
  identificador_sesion: string;
}

export interface OpcionItem {
  id: string;
  etiqueta: string;
  icono?: 'feliz' | 'neutral' | 'triste';
}

@Component({
  selector: 'app-encuesta',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './encuesta.component.html',
  styleUrl: './encuesta.component.scss',
})
export class EncuestaComponent implements OnInit{
  private readonly supabase = inject(RegistroSupabaseService);private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  usuarioActual = this.auth.currentUser;

  async ngOnInit(): Promise<void> {
    let user = this.auth.currentUser();

    // Por si al recargar la página el signal aún no terminó de cargarse
    if (!user && typeof (this.auth as any).cargarUsuarioActual === 'function') {
      user = await (this.auth as any).cargarUsuarioActual();
    }

    if (!user) {
      await this.router.navigate(['/login']);
      return;
    }
    user = this.usuarioActual();
  }
  private fb = inject(FormBuilder);
  guardadoExitoso = signal(false);
  errorGuardado = signal(false);
  enviando = signal(false);

  @ViewChild('primerCampo') primerCampo?: ElementRef<HTMLInputElement>;

  irAlInicio(): void {
    const elemento = this.primerCampo?.nativeElement;
    if (!elemento) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    elemento.scrollIntoView({ behavior: 'smooth', block: 'center' });
    // Pequeño retraso para que el foco funcione bien tras cerrar un modal o limpiar
    setTimeout(() => {
      elemento.focus({ preventScroll: true });
    }, 150);
  }

  // Opciones Radio (Selección única)
  readonly opcionesGustaCocinar: OpcionItem[] = [
    { id: 'si', etiqueta: 'Sí' },
    { id: 'no', etiqueta: 'No' },
  ];

  // Opciones Múltiples / Selección por bloques
  readonly opcionesPersonas: OpcionItem[] = [
    { id: '1', etiqueta: '1' },
    { id: '2', etiqueta: '2' },
    { id: '3', etiqueta: '3' },
    { id: '4', etiqueta: '4' },
    { id: 'mas-de-4', etiqueta: 'Más de 4' },
  ];

  readonly opcionesLlamada:OpcionItem[]=[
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
    { id: 'empleado', etiqueta: 'Empleado' },
    { id: 'empresario', etiqueta: 'Empresario' },
    { id: 'comerciante', etiqueta: 'Comerciante' },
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
  // Signals para campos de opción múltiple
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
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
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

    // Ajusta los id de pregunta según tu tabla en Supabase
    const respuestas: { pregunta_id: number; valor: string; identificador_sesion: string }[] = [
      { pregunta_id: 1, valor: nombre.toUpperCase(), identificador_sesion: folio },
      { pregunta_id: 2, valor: telefono, identificador_sesion: folio },
      { pregunta_id: 3, valor: direccion.toUpperCase(), identificador_sesion: folio },
      { pregunta_id: 4, valor: horarioLlamada.toUpperCase(), identificador_sesion: folio },
      { pregunta_id: 5, valor: gustaCocinar.toUpperCase(), identificador_sesion: folio },
      { pregunta_id: 6, valor: personasCocina.toUpperCase(), identificador_sesion: folio },
      { pregunta_id: 7, valor: utensilios.toUpperCase(), identificador_sesion: folio },
      { pregunta_id: 8, valor: inversionSemanal.toUpperCase(), identificador_sesion: folio },
      { pregunta_id: 9, valor: ocupacion.toUpperCase(), identificador_sesion: folio },
      { pregunta_id: 10, valor: actitud.toUpperCase(), identificador_sesion: folio },
      { pregunta_id: 11, valor: clasificacion, identificador_sesion: folio },
      { pregunta_id: 12, valor: encuestador, identificador_sesion: folio },
      { pregunta_id: 13, valor: lugar.toUpperCase(), identificador_sesion: folio },
      { pregunta_id: 14, valor: folio, identificador_sesion: folio },
    ];

    this.enviando.set(true);

    for (const item of respuestas) {
      this.guardarRegistro(item.pregunta_id, item.valor, item.identificador_sesion);
    }
    
  this.guardadoExitoso.set(true);
  }

  guardarRegistro(idRespuesta: number, valor: string, sesion: string): void {
    this.supabase
      .guardarRespuestas({
        pregunta_id: idRespuesta,
        valor:valor,
        identificador_sesion: sesion,
      })
      .subscribe({
        next: (ok) => {
          this.enviando.set(false);
          if (ok) {
            console.log(`Guardada pregunta ${idRespuesta}:`, valor);
          } else {
            console.warn(`No se confirmó guardado para pregunta ${idRespuesta}`);
          }
        },
        error: (err) => {
          this.enviando.set(false);
          console.error(`Error al guardar pregunta ${idRespuesta}:`, err);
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
      actitud: '',
      clasificacion: '',
    });

    this.utensiliosSeleccionados.set([]);
    this.ocupacionSeleccionada.set([]);
    this.form.markAsPristine();
    this.form.markAsUntouched();

  }
    ultimoFolio = signal<number>(0);
    siguienteFolio(longitud = 0): string {
    const next = this.ultimoFolio() + 1;
    return longitud > 0 ? String(next).padStart(longitud, '0') : String(next);
  }

  asignarSiguienteFolio(longitud = 0): void {
    this.form.get('folio')?.setValue(this.siguienteFolio(longitud));
    this.form.get('folio')?.markAsTouched();
  }
}