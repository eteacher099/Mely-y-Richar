import { $, $$, esc } from '../lib/dom.js';
import { submitScore, answerPoints, missPenalty } from '../lib/scores.js';
import { scorePanelHtml, mountScorePanel } from '../components/score-panel.js';

const FEEDBACK_MS = 1000;

const shuffle = arr => {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

/**
 * Baraja las opciones de cada pregunta (recalculando el índice de la respuesta correcta) y,
 * si `order` es true, también el orden de las preguntas.
 */
export function shuffleQuestions(questions, order = true) {
  return (order ? shuffle(questions) : questions).map(({ q, o, a }) => {
    const order = shuffle(o.map((_, i) => i));
    return { q, o: order.map(i => o[i]), a: order.indexOf(a) };
  });
}

/**
 * Crea una vista de trivia. Puntaje: cada acierto suma answerPoints(ms) — 50 base + hasta 150
 * por rapidez — y cada error resta missPenalty(ms) — 50 base + hasta 100 por rapidez — para que
 * no convenga responder sin leer (ver lib/scores.js). Durante la partida el marcador puede quedar
 * negativo; el puntaje final nunca baja de 0 (el servidor no acepta negativos). El ranking ordena por puntos.
 * @param {{game: string, title: string, questions: {q: string, o: string[], a: number}[], shuffle?: boolean, pick?: number}} opts
 *   game:    id con el que se guarda el puntaje (debe existir en GAMES de google-scripts/scores.gs)
 *   shuffle: barajar también el orden de las preguntas (las opciones se barajan siempre, en cada
 *            partida, para que la respuesta correcta no quede en la misma posición)
 *   pick:    cuántas preguntas tomar al azar del banco en cada partida (por defecto, todas)
 */
export function createQuiz({ game, title, questions: source, shuffle: mix = false, pick = 0 }) {
  return () => {
    const all = shuffleQuestions(source, mix || pick > 0);
    const questions = pick ? all.slice(0, pick) : all;

    return {
      html: `
        <section class="s sea">
          <h2>${esc(title)}</h2>
          <p class="quiz-hint">¡Entre más rápido aciertes, más puntos! ⚡ Pero lee bien: los errores restan.</p>
          <div id="quiz"></div>
        </section>`,

      mount(root) {
        const box = $('#quiz', root);
        const total = questions.length;
        const startedAt = Date.now();
        const times = [];
        let index = 0;
        let correct = 0;
        let points = 0;
        let askedAt = 0;
        let pending;

        const ask = () => {
          const q = questions[index];
          box.innerHTML = `
            <div class="quiz-hud">
              <span>Pregunta ${index + 1} de ${total}</span>
              <b class="pill">Puntos: ${points}</b>
            </div>
            <p class="q">${esc(q.q)}</p>
            ${q.o.map((opt, j) => `<button type="button" class="o" data-j="${j}">${esc(opt)}</button>`).join('')}
            <p class="quiz-feedback" aria-live="polite"></p>`;
          askedAt = performance.now();
        };

        const finish = () => {
          const avg = times.reduce((a, b) => a + b, 0) / times.length / 1000;
          points = Math.max(0, points);
          box.innerHTML = `
            <div class="result-emoji" aria-hidden="true">${correct === total ? '🏆' : '🎉'}</div>
            <p class="q">${points} puntos</p>
            <p class="quiz-summary">Acertaste <b>${correct} de ${total}</b> · Tiempo promedio <b>${avg.toFixed(1)} s</b></p>
            ${scorePanelHtml()}
            <a class="btn" href="#juego">Más juegos</a>`;
          mountScorePanel(box, game, submitScore({
            game, score: points, max: total, correct, durationMs: Date.now() - startedAt,
          }));
        };

        box.addEventListener('click', e => {
          const btn = e.target.closest('.o');
          if (!btn || btn.disabled) return;

          const ms = performance.now() - askedAt;
          times.push(ms);
          const q = questions[index];
          const options = $$('.o', box);
          options.forEach(o => { o.disabled = true; });
          const feedback = $('.quiz-feedback', box);

          if (Number(btn.dataset.j) === q.a) {
            const gained = answerPoints(ms);
            correct++;
            points += gained;
            btn.classList.add('ok');
            feedback.textContent = `+${gained} · ${(ms / 1000).toFixed(1)} s`;
            feedback.className = 'quiz-feedback is-ok';
          } else {
            const lost = missPenalty(ms);
            points -= lost;
            btn.classList.add('no');
            options[q.a]?.classList.add('ok');
            feedback.textContent = `−${lost} · ${(ms / 1000).toFixed(1)} s`;
            feedback.className = 'quiz-feedback is-bad';
          }
          $('.quiz-hud .pill', box).textContent = `Puntos: ${points}`;

          index++;
          pending = setTimeout(index < total ? ask : finish, FEEDBACK_MS);
        });

        ask();
        return () => clearTimeout(pending);
      },
    };
  };
}
