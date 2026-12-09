// Serve i file di /video/ anche a pezzi (richieste Range, risposta 206).
// Gli asset statici di Workers rispondono sempre con il file intero, e
// Safari su iPhone non riproduce un video se non riceve i pezzi che chiede.
// Il resto del sito non passa di qui (vedi run_worker_first in wrangler.jsonc).

export default {
  async fetch(request, env) {
    const risposta = await env.ASSETS.fetch(request);
    if (risposta.status !== 200) return risposta;

    const intestazioni = new Headers(risposta.headers);
    intestazioni.set('Accept-Ranges', 'bytes');

    const range = request.headers.get('Range');
    if (!range || request.method !== 'GET') {
      return new Response(risposta.body, { status: 200, headers: intestazioni });
    }

    const pezzo = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!pezzo || (pezzo[1] === '' && pezzo[2] === '')) {
      return new Response(risposta.body, { status: 200, headers: intestazioni });
    }

    const dati = await risposta.arrayBuffer();
    const totale = dati.byteLength;
    let inizio;
    let fine;
    if (pezzo[1] === '') {
      // «bytes=-N»: gli ultimi N byte
      inizio = Math.max(0, totale - Number(pezzo[2]));
      fine = totale - 1;
    } else {
      inizio = Number(pezzo[1]);
      fine = pezzo[2] === '' ? totale - 1 : Math.min(Number(pezzo[2]), totale - 1);
    }

    if (inizio >= totale || inizio > fine) {
      return new Response(null, {
        status: 416,
        headers: { 'Content-Range': `bytes */${totale}`, 'Accept-Ranges': 'bytes' },
      });
    }

    intestazioni.set('Content-Range', `bytes ${inizio}-${fine}/${totale}`);
    intestazioni.set('Content-Length', String(fine - inizio + 1));
    return new Response(dati.slice(inizio, fine + 1), { status: 206, headers: intestazioni });
  },
};
