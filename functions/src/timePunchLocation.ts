import type {DocumentReference, Transaction} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';

export interface PunchArea {
  latitude: number;
  longitude: number;
  radius: number;
}

function hasCoordinates(value: unknown): value is Pick<PunchArea, 'latitude' | 'longitude'> {
  if (!value || typeof value !== 'object') return false;
  const {latitude, longitude} = value as Partial<PunchArea>;
  return typeof latitude === 'number' && Math.abs(latitude) <= 90 &&
    typeof longitude === 'number' && Math.abs(longitude) <= 180;
}

function isArea(value: unknown): value is PunchArea {
  if (!hasCoordinates(value)) return false;
  const {radius} = value as Partial<PunchArea>;
  return typeof radius === 'number' && Number.isInteger(radius) && radius >= 20 && radius <= 1000;
}

function distanceMetres(from: PunchArea, to: Pick<PunchArea, 'latitude' | 'longitude'>) {
  const radians = Math.PI / 180;
  const latitude = (to.latitude - from.latitude) * radians;
  const longitude = (to.longitude - from.longitude) * radians;
  const arc = Math.sin(latitude / 2) ** 2 +
    Math.cos(from.latitude * radians) * Math.cos(to.latitude * radians) * Math.sin(longitude / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(Math.min(1, arc)));
}

export function punchAreaDepartments(profile: FirebaseFirestore.DocumentData) {
  const departments: unknown[] = [
    profile.dept, profile.department,
    ...(Array.isArray(profile.depts) ? profile.depts : []),
    ...(Array.isArray(profile.departments) ? profile.departments : []),
  ];
  return [...new Set(departments.filter((id): id is string => typeof id === 'string' &&
    id.length > 0 && !id.includes('/')))];
}

async function locationsFor(tx: Transaction, scope: DocumentReference, hasLegacy: boolean) {
  const [locations, legacy] = await Promise.all([
    tx.get(scope.collection('locations')),
    hasLegacy ? tx.get(scope) : null,
  ]);
  return [...locations.docs.map(doc => doc.data()), ...(legacy?.exists ? [legacy.data()] : [])];
}

export async function readPunchAreas(tx: Transaction, tenant: DocumentReference, uid: string,
  profile: FirebaseFirestore.DocumentData) {
  const personal = await locationsFor(tx, tenant.collection('timePunchEmployees').doc(uid), false);
  if (personal.length) return personal;
  const sectors = await Promise.all(punchAreaDepartments(profile).map(department =>
    locationsFor(tx, tenant.collection('timePunchDepartments').doc(department), true)));
  const sectorAreas = sectors.flat();
  if (sectorAreas.length) return sectorAreas;
  return locationsFor(tx, tenant.collection('timePunchAreas').doc('company'), true);
}

export function confirmPunchLocation(position: unknown, areas: unknown[]) {
  const configured = areas.filter(isArea);
  if (!configured.length) {
    throw new HttpsError('failed-precondition', 'Seu local de ponto ainda não foi configurado. Solicite uma batida manual.');
  }
  if (!hasCoordinates(position)) {
    throw new HttpsError('failed-precondition', 'Autorize a localização do aparelho ou solicite uma batida manual.');
  }
  const {accuracy} = position as {accuracy?: unknown};
  if (typeof accuracy !== 'number' || !Number.isFinite(accuracy) || accuracy <= 0) {
    throw new HttpsError('failed-precondition', 'Não foi possível confirmar a precisão da localização. Tente novamente ou solicite uma batida manual.');
  }
  const distances = configured.map(area => ({area, distance: distanceMetres(area, position)}));
  if (distances.some(({area, distance}) => distance + accuracy <= area.radius)) return;
  if (distances.some(({area, distance}) => distance <= area.radius + accuracy)) {
    throw new HttpsError('failed-precondition',
      `Localização imprecisa (margem de ${Math.ceil(accuracy)} m informada pelo aparelho). Tente pelo celular com a localização precisa ativada ou solicite uma batida manual.`);
  }
  throw new HttpsError('failed-precondition', 'Você está fora da área autorizada. Solicite uma batida manual.');
}
