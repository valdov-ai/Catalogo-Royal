import { CommonModule } from '@angular/common';
import { Component, inject, signal, ViewChild, AfterViewInit, OnDestroy, ChangeDetectionStrategy, NgZone, ElementRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink,Router, ActivatedRoute } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { Meta } from '@angular/platform-browser';
import { RegistroSupabaseService } from '../../services/registro-supabase.service';
import { Wheel } from 'spin-wheel';
import confetti from 'canvas-confetti';

interface LandingLead {
  nombre: string;
  email: string;
  telefono: string;
  cp: string;
  consentimiento: boolean;
  terminos: boolean;
}

interface PremioItem {
  label: string;
  backgroundColor: string;
  premio: string;
  descripcion: string;
  esGanador?: boolean;
  uImg:string;
  image?: HTMLImageElement;
}

interface TemaRuleta {
  borderColor?: string;
  borderWidth?: number;
  lineColor?: string;
  lineWidth?: number;
  isLabelVisible?:boolean;
  itemLabelFontFamily?: string;
  itemLabelFontSizeMax?: number;
  itemLabelColors?: string[];
  overlayImage?: HTMLImageElement;
  [key: string]: unknown;
}

export const TEMA_NEON: TemaRuleta = {
  borderColor: '#1e1b4b',
  borderWidth: 6,
  lineColor: '#312e81',
  lineWidth: 2,
  isLabelVisible: false,
  itemLabelFontFamily: 'Arial, sans-serif',
  itemLabelFontSizeMax: 20,
  itemLabelColors: ['#ffffff', '#0f172a']
};

@Component({
  selector: 'app-ruleta-sorteo',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './gana.component.html',
  styleUrls: ['./gana.component.scss']
})

export class GanaComponent implements AfterViewInit, OnDestroy {
  //FROM

  private readonly supabase = inject(RegistroSupabaseService);
  private readonly router = inject(Router);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly route = inject(ActivatedRoute);

  utm = signal<{ source: string; medium: string; campaign: string; term: string; content: string }>({
    source: '', medium: '', campaign: '', term: '', content: ''
  });

  @ViewChild('videoCampania') videoCampania!: ElementRef<HTMLVideoElement>;
  isMuted = signal(true);

  constructor() {
    this.title.setTitle('Gira y Gana!');
    this.meta.updateTag({name: 'description',content: 'Gira y Gana!. Registra tus datos y recibe una asesoría personalizada y un regalo.'});
    this.meta.updateTag({name: 'og:description',content: 'Gira y Gana!. Registra tus datos y recibe asesoría personalizada y un regalo.'});
    this.meta.updateTag({name: 'twitter:description',content: 'Gira y Gana!. Registra tus datos y recibe asesoría personalizada y un regalo.'});
    this.meta.updateTag({property: 'og:description',content: 'Gira y Gana!. Registra tus datos y recibe asesoría personalizada y un regalo.'});
    this.meta.updateTag({property: 'og:image',content: 'https://www.musemex.com/assets/img/campania.webp'});
    this.meta.updateTag({property: 'og:url',content: 'https://www.musemex.com/cambia-tu-sarten/'});
    this.meta.updateTag({name: 'twitter:image',content: 'https://www.musemex.com/assets/img/campania.webp'});

    const params = this.route.snapshot.queryParamMap;
    this.utm.set({
      source: params.get('utm_source') ?? 'Organico',
      medium: params.get('utm_medium') ?? 'Ruleta',
      campaign: params.get('utm_campaign') ?? 'Premios-Degustacion',
      term: params.get('utm_term') ?? '',
      content: params.get('utm_content') ?? ''});
  }
  
  showAviso = signal(false);

  private readonly avisoUrl = 'https://musemex.com/aviso-de-privacidad';
  private readonly terminosUrl = 'https://musemex.com/terminos-y-condiciones';

  openAviso(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    window.open(this.avisoUrl, '_blank', 'noopener,noreferrer');
  } 
  openTerminos(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    window.open(this.terminosUrl, '_blank', 'noopener,noreferrer');
  }

  lead = signal<LandingLead>({
      nombre: '',
      email: '',
      telefono: '',
      cp: '',
      consentimiento: false,
      terminos:false
    });


  isSubmitting = signal(false);
  error = signal('');
  success = signal('');

    updateField<K extends keyof LandingLead>(field: K, value: LandingLead[K]): void {
      this.lead.set({ ...this.lead(), [field]: value });
    }

    private normalizePhone(value: string): string {
      return (value || '').replace(/\D/g, '');
    }
  //**********/
  @ViewChild('wheelContainer') container!: ElementRef<HTMLElement>;
  private ngZone = inject(NgZone);
  private wheel?: InstanceType<typeof Wheel>;
  listo = signal(false);

  premios: PremioItem[] = [
    { label: '', backgroundColor: '#FAFAF0', premio:'Tu regalo: una Espatula', descripcion: 'Espatula Servidora de acero.', uImg:'./assets/img/Pala.jpeg', esGanador: true },
    { label: '', backgroundColor: '#FAFAF0', premio:'Tu regalo: un Cuchillo 5"', descripcion: 'Cuchillo Santoku 5".', uImg:'./assets/img/Santoku.jpeg', esGanador: true },
    { label: '', backgroundColor: '#FAFAF0', premio:'Tu regalo: una Espatula', descripcion: 'Espatula, Precision Series.', uImg:'/assets/img/PalaCarne.jpeg', esGanador: true },
    { label: '', backgroundColor: '#FAFAF0', premio:'Tu regalo: un Batidor de Globo', descripcion: 'Batidor de Globo, Precision Series.', uImg:'./assets/img/GloboBatir.jpeg', esGanador: true },
    { label: '', backgroundColor: '#FAFAF0', premio:'Tu regalo: un Cuchillo 3.5"', descripcion: 'Cuchillo Santoku 3.5".', uImg:'/assets/img/Santoku35.png', esGanador: true },
    { label: '', backgroundColor: '#FAFAF0', premio:'Tu regalo: una Cuchara', descripcion: 'Cuchara para Pasta de acero.', uImg:'/assets/img/CucharaPasta.png', esGanador: true }
  ];

  girando = signal(false);
  mostrarModal = signal(false);
  ganador = signal<PremioItem>(this.premios[0]);

  async ngAfterViewInit() {
    const rutasImagenes: Record<number, string> = {
      0: './assets/img/pala-v.svg',
      1: './assets/img/santoku-5.svg',
      2: './assets/img/PalaCarne-v.svg',
      3: './assets/img/globo-v.svg',
      4: './assets/img/santoku-3V.svg',
      5: './assets/img/cucharaPasta-v.svg'
    };

    const [, overlayImg] = await Promise.all([
      Promise.all(
        Object.entries(rutasImagenes).map(([idxStr, src]) => {
          const idx = Number(idxStr);
          return this.cargarImagen(src)
            .then((img) => {
              this.premios[idx].image = img;
            })
            .catch((err) => {
              console.warn(`No se pudo cargar la imagen del premio ${src}:`, err);
            });
        })
      ),
      this.cargarImagen('./assets/img/example-2-overlay.svg').catch((err) => {
        console.warn('No se pudo cargar overlayImage:', err);
        return undefined;
      })
    ]);

    this.wheel = new Wheel(this.container.nativeElement, {
  ...TEMA_NEON,
  items: this.premios,
  overlayImage: overlayImg,
  onRest: (event: { currentIndex: number }) => {
    this.ngZone.run(() => {
      const itemGanador = this.premios[event.currentIndex];
      this.ganador.set(itemGanador);
      this.girando.set(false);
      this.mostrarModal.set(true);

  
        this.lanzarConfeti();
      
    });
  }
});

    //this.wheel = new Wheel(this.container.nativeElement, props);
    this.listo.set(true);
  }

  private cargarImagen(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = (err) => reject(err);
      img.src = src;
    });
  }

  lanzarConfeti() {
    confetti({
      particleCount: 70,
      angle: 60,
      spread: 55,
      origin: { x: 0, y: 0.7 },
      zIndex: 1100
    });
    confetti({
      particleCount: 70,
      angle: 120,
      spread: 55,
      origin: { x: 1, y: 0.7 },
      zIndex: 1100
    });
    confetti({
      particleCount: 90,
      spread: 360,
      startVelocity: 35,
      decay:0.92,
      scalar: 1,
      origin: { x: 0.5, y: 0.5 },
      zIndex: 1100
    });
  }

  lanzarConfetiConfirmacion(){
    // Stars with custom colors
    confetti({
      particleCount: 50,
      spread: 70,
      shapes: ['star'],
      colors: ['#FFE400', '#FFBD00', '#E89400', '#FFCA6C']
    });

    // Custom Emoji / Text shape
    const scalar = 2;
    const partyEmoji = confetti.shapeFromText({ text: '✨ Gracias ✨', scalar });

    confetti({
      shapes: [partyEmoji],
      scalar,
      particleCount: 30,
      spread: 80
    });
  }

  girar() {
    if (!this.wheel || !this.listo() || this.girando()) return;
    this.mostrarModal.set(false);
    this.girando.set(true);

    const indiceObjetivo = Math.floor(Math.random() * this.premios.length);
    this.wheel.spinToItem(indiceObjetivo, 4000, true, 4, 1);
  }

  cerrarModal() {
    this.mostrarModal.set(false);
    confetti.reset();
  }

  ngOnDestroy() {
    this.wheel?.remove();
    confetti.reset();
  }

  onSubmit(): void {
    this.error.set('');
    this.success.set('');

    const data = this.lead();

    if (!data.nombre.trim()) {
      this.error.set('Captura tu nombre.');
      return;
    }
    if (!data.email.trim()) {
      data.email='NoAplica';
    }
    const telefono = this.normalizePhone(data.telefono);
    if (!telefono || telefono.length !== 10) {
      this.error.set('El teléfono debe tener 10 dígitos.');
      return;
    }
    if (!data.cp.trim()) {
      this.error.set('Captura tu dirección.');
      return;
    }
    if (!data.consentimiento) {
      this.error.set('Debes aceptar el Aviso de Privacidad para continuar.');
      return;
    }
    if (!data.terminos) {
      this.error.set('Debes aceptar los Terminos y Condiciones para continuar.');
      return;
    }
    this.isSubmitting.set(true);
    
    this.supabase.guardarReferidoLanding({
      nombre: data.nombre.trim(),
      telefono,
      email: data.email.trim(),
      cp: data.cp.trim(),
      origen: this.ganador().premio,
      utm_source: this.utm().source,
      utm_medium: this.utm().medium,
      utm_campaign: this.utm().campaign,
      utm_term: this.utm().term,
      utm_content: this.utm().content
    }).subscribe(ok => {
      this.isSubmitting.set(false);
      if (ok) {
        this.success.set('...');
        this.lead.set({ nombre: '', email: '', telefono: '', cp: '', consentimiento:false, terminos:false });
        this.cerrarModal();
        this.lanzarConfetiConfirmacion();
        //this.router.navigate(['/cambia-tu-sarten/gracias']);
      }else {
        this.error.set('No se pudo guardar tu registro. Intenta nuevamente.');
      }
    });
  }
}