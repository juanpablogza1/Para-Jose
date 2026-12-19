#!/usr/bin/env node
/* Cifrado de Tubo MX. Sin dependencias: solo el módulo crypto de Node 18 o más nuevo.

   La app vive cifrada en app.bin (AES-256-GCM). La llave de datos se guarda en llave.json,
   envuelta con una llave que sale del usuario y la contraseña (PBKDF2-SHA256, 600,000 vueltas).
   Nadie la puede abrir sin esas credenciales, tampoco una sesión de Claude.

   Para editar en una sesión nueva:
     1. node herramientas/cifrado.mjs sesion            imprime un enlace para el dueño.
     2. El dueño abre el enlace, escribe usuario y contraseña y pega en el chat el código TMX1.
     3. node herramientas/cifrado.mjs abrir 'TMX1.…'    guarda la llave en .llave/ y descifra app.bin en fuente/.
     4. Edita fuente/, sube VERSION en fuente/js/app.js y corre: node herramientas/cifrado.mjs cerrar
     5. Sube solo lo cifrado. fuente/ y .llave/ están en .gitignore: nunca deben subirse.
   Para agregar un usuario: sesion --agregar; el dueño escribe sus datos y los del usuario nuevo.
   Otros: historial (cifra un git bundle en historial.bin), historial-abrir, olvidar (borra .llave/ y fuente/). */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LL = path.join(RAIZ, '.llave'), FU = path.join(RAIZ, 'fuente');
const SITIO = 'https://juanpablogza1.github.io/Para-Jose/';
const ARCH = { html: 'shell.html', css: ['css/app.css'], js: ['js/iconos.js', 'js/datos.js', 'js/estrategia.js', 'js/app.js'], otros: ['NOTAS.md'] };
const TODOS = [ARCH.html, ...ARCH.css, ...ARCH.js, ...ARCH.otros];
const IT = 600000, AAD_CLAUDE = Buffer.from('tubomx-claude-v1');

const b64 = b => Buffer.from(b).toString('base64url');
const d64 = s => Buffer.from(s, 'base64url');
const lee = f => fs.readFileSync(path.join(RAIZ, f));
const existe = f => fs.existsSync(path.join(RAIZ, f));

function cifra(llave, iv, datos, aad) {
  const c = crypto.createCipheriv('aes-256-gcm', llave, iv); c.setAAD(aad);
  return Buffer.concat([c.update(datos), c.final(), c.getAuthTag()]);
}
function descifra(llave, iv, ct, aad) {
  const d = crypto.createDecipheriv('aes-256-gcm', llave, iv); d.setAAD(aad); d.setAuthTag(ct.subarray(ct.length - 16));
  return Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
}
/* Archivo cifrado: 4 bytes de firma, 1 de banderas (reservado), 12 de IV y el texto cifrado con su etiqueta. La cabecera va como AAD. */
function sella(firma, datos, dek) {
  const cab = Buffer.concat([Buffer.from(firma), Buffer.from([0])]), iv = crypto.randomBytes(12);
  return Buffer.concat([cab, iv, cifra(dek, iv, datos, cab)]);
}
function abre(firma, b, dek) {
  if (b.subarray(0, 4).toString() !== firma) throw new Error('Firma inesperada: no es un archivo ' + firma);
  return descifra(dek, b.subarray(5, 17), b.subarray(17), b.subarray(0, 5));
}
function dek() {
  const f = path.join(LL, 'dek');
  if (!fs.existsSync(f)) throw new Error('No hay llave en .llave/. Corre «sesion» y luego «abrir» con el código del dueño.');
  return fs.readFileSync(f);
}

function sesion() {
  fs.mkdirSync(LL, { recursive: true, mode: 0o700 });
  const ec = crypto.createECDH('prime256v1'); ec.generateKeys();
  fs.writeFileSync(path.join(LL, 'sesion.json'), JSON.stringify({ d: b64(ec.getPrivateKey()), p: b64(ec.getPublicKey()) }), { mode: 0o600 });
  const nueva = !existe('llave.json') || process.argv.includes('--nueva'), agrega = process.argv.includes('--agregar');
  console.log(SITIO + 'llave.html#' + (nueva ? 'nueva&' : agrega ? 'agregar&' : '') + 'pk=' + b64(ec.getPublicKey()));
}

function abrir(codigo) {
  if (!codigo) throw new Error('Falta el código TMX1.');
  const fs_ = path.join(LL, 'sesion.json');
  if (!fs.existsSync(fs_)) throw new Error('No hay sesión abierta. Corre «sesion» y manda el enlace nuevo: cada código sirve una sola vez.');
  const ses = JSON.parse(fs.readFileSync(fs_, 'utf8'));
  const t = codigo.replace(/\s+/g, '');
  if (!t.startsWith('TMX1.')) throw new Error('El código debe empezar con TMX1.');
  let o;
  try { o = JSON.parse(d64(t.slice(5)).toString('utf8')); } catch (x) { throw new Error('El código llegó cortado. Pide que lo copie completo.'); }
  const ec = crypto.createECDH('prime256v1'); ec.setPrivateKey(d64(ses.d));
  const eph = d64(o.p), comun = ec.computeSecret(eph);
  const k = Buffer.from(crypto.hkdfSync('sha256', comun, eph, AAD_CLAUDE, 32));
  let pl;
  try { pl = descifra(k, d64(o.iv), d64(o.c), AAD_CLAUDE); } catch (x) { throw new Error('El código es de otro enlace o llegó cortado. Manda un enlace nuevo.'); }
  const llave = pl.subarray(0, 32), huella = pl.subarray(32, 64);
  const esperada = o.e ? crypto.createHash('sha256').update(JSON.stringify(o.e)).digest() : Buffer.alloc(32);
  if (!crypto.timingSafeEqual(huella, esperada)) throw new Error('El código llegó incompleto o alterado.');
  if (o.m === 'nueva') {
    if (existe('llave.json') && !process.argv.includes('--reemplazar')) throw new Error('Ya hay llave.json. Usa --reemplazar solo si el dueño quiere empezar de cero.');
    fs.writeFileSync(path.join(RAIZ, 'llave.json'), JSON.stringify({ v: 1, it: IT, u: [o.e] }) + '\n');
    console.log('llave.json creado con el usuario nuevo.');
  }
  if (o.m === 'agregar') {
    const fd = path.join(LL, 'dek');
    if (fs.existsSync(fd) && !crypto.timingSafeEqual(fs.readFileSync(fd), llave)) throw new Error('La llave no coincide con la de esta app.');
    const L = JSON.parse(lee('llave.json'));
    if (L.u.some(x => x.s === o.e.s)) throw new Error('Ese usuario ya estaba agregado.');
    L.u.push(o.e); fs.writeFileSync(path.join(RAIZ, 'llave.json'), JSON.stringify(L) + '\n');
    console.log('Usuario agregado a llave.json. Ahora hay ' + L.u.length + '.');
  }
  fs.mkdirSync(LL, { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(LL, 'dek'), llave, { mode: 0o600 });
  fs.rmSync(path.join(LL, 'sesion.json'));
  console.log('Llave de datos guardada en .llave/dek. La llave de la sesión se borró.');
  if (existe('app.bin')) descifrarApp();
}

function descifrarApp() {
  const p = JSON.parse(abre('TMX1', lee('app.bin'), dek()).toString('utf8'));
  for (const [f, txt] of Object.entries(p.archivos)) {
    if (f.includes('..') || path.isAbsolute(f)) throw new Error('Ruta no válida en el paquete: ' + f);
    const d = path.join(FU, f); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.writeFileSync(d, txt);
  }
  console.log('Versión ' + p.v + ' descifrada en fuente/.');
}

function cerrar() {
  const sueltos = ['css/app.css', ...ARCH.js].filter(existe);
  if (sueltos.length) throw new Error('Hay archivos sin cifrar en la raíz: ' + sueltos.join(', ') + '. Muévelos a fuente/.');
  const archivos = {};
  for (const f of TODOS) archivos[f] = fs.readFileSync(path.join(FU, f), 'utf8');
  const v = /var VERSION = '([^']+)'/.exec(archivos['js/app.js'])[1];
  const paquete = { v, html: ARCH.html, css: ARCH.css, js: ARCH.js, archivos };
  fs.writeFileSync(path.join(RAIZ, 'app.bin'), sella('TMX1', Buffer.from(JSON.stringify(paquete)), dek()));
  /* Misma versión en la entrada, en el service worker y en la copia que se cachea */
  const ix = path.join(RAIZ, 'index.html'), sw = path.join(RAIZ, 'sw.js');
  fs.writeFileSync(ix, fs.readFileSync(ix, 'utf8').replace(/\?v=[\d.]+/g, '?v=' + v).replace(/var VER = '[^']*'/, "var VER = '" + v + "'"));
  fs.writeFileSync(sw, fs.readFileSync(sw, 'utf8').replace(/var VERSION = 'tubomx-[^']*', V = '\?v=[^']*'/, "var VERSION = 'tubomx-" + v + "', V = '?v=" + v + "'"));
  const prueba = JSON.parse(abre('TMX1', lee('app.bin'), dek()).toString('utf8'));
  if (prueba.archivos['js/app.js'] !== archivos['js/app.js']) throw new Error('La comprobación de app.bin falló.');
  console.log('app.bin listo: versión ' + v + ', ' + lee('app.bin').length.toLocaleString('es-MX') + ' bytes. Comprobado al descifrar.');
}

function historial() {
  const tmp = path.join(LL, 'historial.bundle');
  execFileSync('git', ['bundle', 'create', tmp, '--all'], { cwd: RAIZ, stdio: 'ignore' });
  fs.writeFileSync(path.join(RAIZ, 'historial.bin'), sella('TMXH', fs.readFileSync(tmp), dek()));
  fs.rmSync(tmp);
  console.log('historial.bin listo: ' + lee('historial.bin').length.toLocaleString('es-MX') + ' bytes.');
}

function historialAbrir() {
  const f = path.join(LL, 'historial.bundle');
  fs.writeFileSync(f, abre('TMXH', lee('historial.bin'), dek()), { mode: 0o600 });
  console.log('Historial en .llave/historial.bundle. Para verlo: git clone .llave/historial.bundle /tmp/historial');
}

function olvidar() {
  fs.rmSync(LL, { recursive: true, force: true }); fs.rmSync(FU, { recursive: true, force: true });
  console.log('Se borraron .llave/ y fuente/.');
}

const C = { sesion, abrir: () => abrir(process.argv[3]), cerrar, historial, 'historial-abrir': historialAbrir, olvidar };
const cmd = process.argv[2];
if (!C[cmd]) { console.log('Uso: node herramientas/cifrado.mjs sesion | abrir <código> | cerrar | historial | historial-abrir | olvidar'); process.exit(1); }
try { C[cmd](); } catch (e) { console.error('Error: ' + e.message); process.exit(1); }
