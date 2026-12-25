/**
 * Cars that can be driven on /ar-drive. Each file is prepared by scripts/ar-drive (metres,
 * front towards +z, wheels as nodes wheel_fl/fr/rl/rr). Only models whose licence allows
 * commercial use and changes: NonCommercial / NoDerivatives models must not be added.
 */
export interface DriveCar {
  file: string;
  name: string;
  /** metres */
  length: number;
  wheelbase: number;
  wheelRadius: number;
  credit: { title: string; author: string; url: string; license: string; licenseUrl: string };
}

const CARS: Record<string, DriveCar> = {
  'kia/sportage': {
    file: '/ar-drive/kia-sportage-2011.glb',
    name: 'Kia Sportage 2011',
    length: 4.45,
    wheelbase: 2.69,
    wheelRadius: 0.34,
    credit: {
      title: 'Kia Sportage (SL 2011-2014)',
      author: 'farhad.Guli',
      url: 'https://sketchfab.com/3d-models/f15205a444fb42f7a2ebf6765a36026a',
      license: 'CC BY 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    },
  },
};

export function driveCar(key: string | null | undefined): DriveCar | null {
  return key && Object.hasOwn(CARS, key) ? CARS[key] : null;
}
