import { NextRequest, NextResponse } from 'next/server';
import { lookupVehicle, detectCountry } from '@/lib/vehicleLookup';
import { lookupUkVehicle } from '@/lib/vehicleLookupUk';
import { getModelInfo } from '@/lib/modelInfo';
import { getHostLocale } from '@/lib/hostLocale';

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get('plate') ?? '';
  const country = detectCountry(raw);

  if (country === 'il') {
    const plate = raw.replace(/\D/g, '');
    if (plate.length < 5 || plate.length > 8) {
      return NextResponse.json({ error: 'Invalid plate number' }, { status: 400 });
    }
    try {
      const result = await lookupVehicle(plate);
      if (result.status === 'not_found') return NextResponse.json({ error: 'Vehicle not found' }, { status: 404 });
      if (result.status === 'error')     return NextResponse.json({ error: 'Government API unavailable' }, { status: 502 });
      const m = result.vehicle.dbMatch;
      // Sent by the /ru and /ar pages. The Arabic pilot shows English model info, never Hebrew.
      const lang = req.nextUrl.searchParams.get('lang');
      const locale = lang === 'ru' ? 'ru' : lang === 'ar' ? 'en' : await getHostLocale();
      const modelInfo = m ? await getModelInfo(m.makeSlug, m.modelSlug, locale, m.year, result.vehicle.fuel).catch(() => null) : null;
      return NextResponse.json({ vehicle: result.vehicle, modelInfo }, { headers: { 'Cache-Control': 'public, s-maxage=86400' } });
    } catch (err) {
      console.error('[vehicle-lookup/il]', err);
      return NextResponse.json({ error: 'Failed to fetch vehicle data' }, { status: 500 });
    }
  }

  if (country === 'uk') {
    try {
      const result = await lookupUkVehicle(raw);
      if (result.status === 'not_found') return NextResponse.json({ error: 'Vehicle not found' }, { status: 404 });
      if (result.status === 'error')     return NextResponse.json({ error: 'DVLA API unavailable' }, { status: 502 });
      return NextResponse.json({ vehicle: result.vehicle }, { headers: { 'Cache-Control': 'public, s-maxage=86400' } });
    } catch (err) {
      console.error('[vehicle-lookup/uk]', err);
      return NextResponse.json({ error: 'Failed to fetch vehicle data' }, { status: 500 });
    }
  }

  return NextResponse.json({ error: 'Invalid plate number' }, { status: 400 });
}
