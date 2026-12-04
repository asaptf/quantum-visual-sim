// Reading and writing the page address.
//
//   ?ex=bell          open a named example (short and stable: this is what the book prints)
//   ?lang=ru          open in this language (each edition of the book links to its own)
//   #2/h0/x1c0        the circuit itself (any edit lands here)
//
// The hash wins over ?ex when both are present, so a shared edit is never replaced by the example.
// Links that are already printed must keep opening: tests/links.test.ts pins them.

import { decodeCircuit, encodeCircuit } from './codec';
import { LANGS, type Lang } from './i18n';
import { presetById } from './presets';
import type { Circuit } from './sim/circuit';

export interface Start {
  circuit: Circuit;
  /** The example being shown, if the circuit is still exactly that example. */
  presetId: string | null;
  /** Language asked for by the link, if any. */
  lang: Lang | null;
  /** The link carried something we could not read; we fell back to the default example. */
  bad: boolean;
}

/** A link copied from a printed page often drags the sentence's punctuation along: drop it. */
function clean(value: string | null): string | null {
  return value === null ? null : value.trim().replace(/[.,;:!?)\]»”'"]+$/u, '');
}

export function parseLang(value: string | null): Lang | null {
  const v = clean(value)?.toLowerCase() ?? null;
  return v && (LANGS as string[]).includes(v) ? (v as Lang) : null;
}

/** Work out what to show from `location.search` and `location.hash`. */
export function readLocation(search: string, hash: string, fallbackPreset: string): Start {
  const params = new URLSearchParams(search);
  const lang = parseLang(params.get('lang'));
  const exId = clean(params.get('ex'));
  const ex = exId ? presetById(exId) : undefined;
  let bad = !!exId && !ex;

  const raw = clean(hash.replace(/^#/, '')) ?? '';
  if (raw) {
    let circuit: Circuit | null = null;
    try {
      circuit = decodeCircuit(decodeURIComponent(raw));
    } catch {
      circuit = null;
    }
    if (circuit) {
      // Keep the example's title only while the circuit is untouched.
      const same = ex && encodeCircuit(ex.make()) === encodeCircuit(circuit);
      return { circuit, presetId: same ? ex.id : null, lang, bad };
    }
    bad = true;
  }
  if (ex) return { circuit: ex.make(), presetId: ex.id, lang, bad };
  return { circuit: presetById(fallbackPreset)!.make(), presetId: fallbackPreset, lang, bad };
}

/** The query and hash for the current state. `lang` is written only when given. */
export function addressFor(circuit: Circuit, presetId: string | null, lang: Lang | null): string {
  const params = new URLSearchParams();
  if (presetId) params.set('ex', presetId);
  if (lang) params.set('lang', lang);
  const q = params.toString();
  return (q ? '?' + q : '') + '#' + encodeCircuit(circuit);
}
