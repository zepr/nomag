/// <reference path="../assets.d.ts" />
import logo1024DataUrl from '../assets/logo_nomag_1024.png?inline';
import icon001 from '../assets/icons/icon001.png?inline';
import icon002 from '../assets/icons/icon002.png?inline';
import icon003 from '../assets/icons/icon003.png?inline';
import icon004 from '../assets/icons/icon004.png?inline';
import icon005 from '../assets/icons/icon005.png?inline';
import icon006 from '../assets/icons/icon006.png?inline';
import icon007 from '../assets/icons/icon007.png?inline';
import icon008 from '../assets/icons/icon008.png?inline';
import icon009 from '../assets/icons/icon009.png?inline';
import icon010 from '../assets/icons/icon010.png?inline';
import icon011 from '../assets/icons/icon011.png?inline';
import icon012 from '../assets/icons/icon012.png?inline';
import icon013 from '../assets/icons/icon013.png?inline';
import icon014 from '../assets/icons/icon014.png?inline';
import icon015 from '../assets/icons/icon015.png?inline';
import icon016 from '../assets/icons/icon016.png?inline';
import icon017 from '../assets/icons/icon017.png?inline';
import icon018 from '../assets/icons/icon018.png?inline';
import icon019 from '../assets/icons/icon019.png?inline';
import icon020 from '../assets/icons/icon020.png?inline';
import icon021 from '../assets/icons/icon021.png?inline';
import icon022 from '../assets/icons/icon022.png?inline';
import icon023 from '../assets/icons/icon023.png?inline';
import icon024 from '../assets/icons/icon024.png?inline';
import icon025 from '../assets/icons/icon025.png?inline';
import icon026 from '../assets/icons/icon026.png?inline';
import icon027 from '../assets/icons/icon027.png?inline';
import icon028 from '../assets/icons/icon028.png?inline';
import icon029 from '../assets/icons/icon029.png?inline';
import icon030 from '../assets/icons/icon030.png?inline';
import icon031 from '../assets/icons/icon031.png?inline';
import icon032 from '../assets/icons/icon032.png?inline';
import icon033 from '../assets/icons/icon033.png?inline';
import icon034 from '../assets/icons/icon034.png?inline';
import icon035 from '../assets/icons/icon035.png?inline';
import icon036 from '../assets/icons/icon036.png?inline';
import icon037 from '../assets/icons/icon037.png?inline';
import icon038 from '../assets/icons/icon038.png?inline';
import icon039 from '../assets/icons/icon039.png?inline';
import icon040 from '../assets/icons/icon040.png?inline';

const COVER_ICON_DATA_URLS: readonly string[] = [
  icon001, icon002, icon003, icon004, icon005,
  icon006, icon007, icon008, icon009, icon010,
  icon011, icon012, icon013, icon014, icon015,
  icon016, icon017, icon018, icon019, icon020,
  icon021, icon022, icon023, icon024, icon025,
  icon026, icon027, icon028, icon029, icon030,
  icon031, icon032, icon033, icon034, icon035,
  icon036, icon037, icon038, icon039, icon040,
];

function decodeBase64DataUrl(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    throw new Error('Format data URL invalide pour ressource PDF');
  }
  const base64 = dataUrl.slice(commaIdx + 1);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function assetUrlToBytes(url: string): Promise<Uint8Array> {
  if (url.startsWith('data:')) {
    return decodeBase64DataUrl(url);
  }
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`Impossible de charger la ressource PDF (${resp.status})`);
  }
  return new Uint8Array(await resp.arrayBuffer());
}

let cachedLogoBytes: Uint8Array | null = null;
let cachedIconBytes: readonly Uint8Array[] | null = null;

export async function getCoverLogoPngBytes(): Promise<Uint8Array> {
  if (!cachedLogoBytes) {
    cachedLogoBytes = await assetUrlToBytes(logo1024DataUrl);
  }
  return cachedLogoBytes;
}

export async function getCoverIconPngBytes(): Promise<readonly Uint8Array[]> {
  if (!cachedIconBytes) {
    cachedIconBytes = await Promise.all(COVER_ICON_DATA_URLS.map(assetUrlToBytes));
  }
  return cachedIconBytes;
}
