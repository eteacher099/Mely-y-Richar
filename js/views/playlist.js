import { CONFIG, coupleName } from '../config.js';
import { $, esc } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { player } from '../lib/player.js';
import { suggestSong, history } from '../lib/notes.js';
import { nameError } from '../components/name-gate.js';
import { spinner } from '../components/spinner.js';
import { sentListHtml, SEND_RESULT } from '../components/sent-list.js';

/**
 * URL del reproductor embebido de Spotify a partir del link normal de la playlist
 * (open.spotify.com/playlist/<id>?si=… → open.spotify.com/embed/playlist/<id>).
 * Sin sesión de Spotify suenan vistas previas de 30 s; con sesión, las canciones completas.
 */
const spotifyEmbed = url => {
  const m = /open\.spotify\.com\/(playlist|album|track)\/([A-Za-z0-9]+)/.exec(url || '');
  return m ? `https://open.spotify.com/embed/${m[1]}/${m[2]}?utm_source=generator` : '';
};

export default function playlist() {
  const embed = spotifyEmbed(CONFIG.playlist);
  return {
    html: `
      <section class="s sea">
        <img class="deco pl-hibiscus" src="img/hibiscus.svg" alt="">
        <img class="deco pl-surf" src="img/surfboard.svg" alt="">
        ${icon('music', 64, 'view-icon')}
        <h2>Nuestra Playlist</h2>
        <p class="sub">Dale play a la mejor banda sonora 🎵</p>

        ${embed ? `
        <iframe class="spotify-embed" src="${esc(embed)}" title="Playlist de la boda de ${esc(coupleName)} en Spotify"
          height="352" loading="lazy" allowfullscreen
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"></iframe>` : ''}

        <a class="btn btn--sun spotify" href="${esc(CONFIG.playlist)}" target="_blank" rel="noopener">
          <span class="spotify-dot" aria-hidden="true">${icon('music', 16)}</span>Abrir en Spotify
        </a>

        <form class="card suggest note-form" id="song-form" novalidate>
          <b class="suggest-title">Sugiere una canción</b>
          <p class="suggest-hint">Los novios reciben tu sugerencia para la playlist 🎶</p>

          <label class="field-label" for="sg-name">Tu nombre <span aria-hidden="true">*</span></label>
          <input type="text" id="sg-name" maxlength="30" autocomplete="given-name" required
            aria-describedby="sg-name-error" value="${esc(player.name)}">
          <p class="form-error" id="sg-name-error" aria-live="polite"></p>

          <label class="field-label" for="sg">Canción <span aria-hidden="true">*</span></label>
          <input type="text" id="sg" placeholder="Canción – Artista" maxlength="100" required aria-describedby="sg-error">
          <p class="form-error" id="sg-error" aria-live="polite"></p>

          <button type="submit" class="btn btn--block">Enviar</button>
          <div class="note-status" id="sg-status" aria-live="polite"></div>
          <div id="sgl">${sentListHtml(history('song'), 'Tus sugerencias')}</div>
        </form>
      </section>`,

    mount(root) {
      const form = $('#song-form', root);
      const name = $('#sg-name', root);
      const song = $('#sg', root);
      const status = $('#sg-status', root);
      const btn = form.querySelector('button[type=submit]');

      const fieldError = (input, msg) => {
        $(`#${input.id}-error`, root).textContent = msg;
        if (msg) input.setAttribute('aria-invalid', 'true');
        else input.removeAttribute('aria-invalid');
      };
      name.addEventListener('input', () => { if (!nameError(name.value)) fieldError(name, ''); });
      song.addEventListener('input', () => { if (song.value.trim()) fieldError(song, ''); });

      form.addEventListener('submit', async e => {
        e.preventDefault();
        const nErr = nameError(name.value);
        const sErr = song.value.trim() ? '' : 'Escribe la canción y el artista.';
        fieldError(name, nErr);
        fieldError(song, sErr);
        if (nErr || sErr) return (nErr ? name : song).focus();

        player.name = name.value;
        btn.disabled = true;
        status.innerHTML = spinner('Enviando tu sugerencia…', { small: true });
        const { status: result } = await suggestSong({ nombre: name.value.trim(), cancion: song.value.trim() });
        if (!form.isConnected) return;
        btn.disabled = false;
        status.innerHTML = `<p class="note-result ${result === 'rejected' ? 'is-error' : 'is-ok'}">${SEND_RESULT[result]}</p>`;
        if (result !== 'rejected') song.value = '';
        $('#sgl', root).innerHTML = sentListHtml(history('song'), 'Tus sugerencias');
      });
    },
  };
}
