declare module 'spin-wheel';
declare module 'spin-wheel' {
  export interface WheelItem {
    label?: string;
    backgroundColor?: string;
    image?: HTMLImageElement;
    imageRadius?: number;
    imageScale?: number;
    [key: string]: unknown;
  }

  export interface WheelProps {
    items?: WheelItem[];
    overlayImage?: HTMLImageElement;
    borderColor?: string;
    borderWidth?: number;
    lineColor?: string;
    lineWidth?: number;
    itemLabelFontFamily?: string;
    itemLabelFontSizeMax?: number;
    itemLabelColors?: string[];
    onRest?: (event: { currentIndex: number; [key: string]: unknown }) => void;
    [key: string]: unknown;
  }

  export class Wheel {
    constructor(container: HTMLElement, props?: WheelProps);
    spinToItem(
      itemIndex: number,
      duration: number,
      spinToCenter?: boolean,
      numberOfRevolutions?: number,
      direction?: number,
      easingFunction?: ((x: number) => number) | null
    ): void;
    remove(): void;
  }
}