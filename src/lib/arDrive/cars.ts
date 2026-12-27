/**
 * Cars that can be driven on /ar-drive. Each file is prepared by scripts/ar-drive (metres,
 * front towards +z, wheels as nodes wheel_fl/fr/rl/rr). Only models whose licence allows
 * commercial use and changes: NonCommercial / NoDerivatives models must not be added.
 */
export interface DriveCar {
  file: string;
  /** small picture for the entry card */
  thumb: string;
  name: string;
  nameHe: string;
  /** metres */
  length: number;
  /** without the mirrors */
  width: number;
  wheelbase: number;
  wheelRadius: number;
  /** materials that light up */
  lamps: { rear: string; front: string };
  credit: { title: string; author: string; url: string; license: string; licenseUrl: string };
}

/** The car every model page offers; the entry card names it. */
export const DEFAULT_CAR = 'hyundai/tucson';

const CARS: Record<string, DriveCar> = {
  'hyundai/tucson': {
    file: '/ar-drive/hyundai-tucson-2025.glb',
    thumb: '/ar-drive/hyundai-tucson-2025.webp',
    name: 'Hyundai Tucson 2025',
    nameHe: 'יונדאי טוסון 2025',
    length: 4.6,
    width: 1.87,
    wheelbase: 2.727,
    wheelRadius: 0.355,
    lamps: { rear: 'red_glass', front: 'tucsonMI_Glass_Light1' },
    credit: {
      title: '2025 Hyundai Tucson Plug-In Hybrid',
      author: '007',
      url: 'https://sketchfab.com/3d-models/d475600c7ede4ff1ad2c2e7315c869b8',
      license: 'CC BY 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    },
  },
};

export function driveCar(key: string | null | undefined): DriveCar | null {
  return key && Object.hasOwn(CARS, key) ? CARS[key] : null;
}
