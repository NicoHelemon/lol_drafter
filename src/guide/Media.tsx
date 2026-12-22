import { useRef, useState } from 'react';
import { illustrations, type Article } from './model';
import { Icon } from './Icon';

function Text({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
        .map((chunk, i) =>
          chunk.startsWith('**') ? (
            <b key={i}>{chunk.slice(2, -2)}</b>
          ) : chunk.startsWith('`') ? (
            <kbd key={i}>{chunk.slice(1, -1)}</kbd>
          ) : (
            chunk
          ),
        )}
    </>
  );
}
function Illustration({ name }: { name: keyof typeof illustrations }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const src = '/guide/' + name + '.webp',
    alt = illustrations[name];
  return (
    <>
      <button
        className="shot"
        aria-label="Enlarge screenshot"
        aria-describedby="image-description"
        onClick={() => dialog.current?.showModal()}
      >
        <img id="image-description" alt={alt} loading="lazy" decoding="async" src={src} />
        <span className="magnify">
          <Icon name="big" />
        </span>
      </button>
      <dialog
        className="zoom"
        aria-label="Enlarged screenshot"
        ref={dialog}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <button aria-label="Close screenshot" onClick={() => dialog.current?.close()}>
          <Icon name="close" size={20} />
        </button>
        <img src={src} loading="lazy" alt={alt} />
      </dialog>
    </>
  );
}
const times = [1, 3, 6];
function Example({ item }: { item: Article }) {
  const player = useRef<HTMLVideoElement>(null);
  const [started, start] = useState(false),
    [current, update] = useState(-1),
    [failed, fail] = useState(false);
  function play(at: number) {
    const el = player.current!;
    start(true);
    el.currentTime = at;
    void el.play().catch((e) => {
      if (e.name !== 'AbortError') fail(true);
    });
  }
  const clip = '/guide/' + item.video;
  const wide = item.image === 'index' || item.image === 'distribution';
  return (
    <div className={'cols' + (wide ? ' wide' : item.video || item.image ? '' : ' plain')}>
      {item.video ? (
        <div className="movie">
          <video
            ref={player}
            aria-label="Pick K’Sante as enemy Support outside the pool"
            playsInline
            controls={started}
            preload="none"
            poster={clip + '.webp'}
            onError={() => fail(true)}
            onTimeUpdate={(e) => {
              const t = e.currentTarget.currentTime;
              update(t < times[1] ? 0 : t < times[2] ? 1 : 2);
            }}
            onEnded={() => update(-1)}
          >
            <source src={clip + '.webm'} type="video/webm" />
            <source src={clip + '.mp4'} type="video/mp4" />
          </video>
          {!started && (
            <>
              <button
                className="over"
                aria-label="Play video"
                onClick={() => {
                  play(0);
                  player.current?.focus({ preventScroll: true });
                }}
              >
                <span>
                  <Icon name="play" size={25} />
                </span>
              </button>
              <span className="duration">0:12</span>
            </>
          )}
          {failed && (
            <a className="fallback" href={clip + '.mp4'}>
              Open MP4 video
            </a>
          )}
        </div>
      ) : item.image ? (
        <Illustration name={item.image} />
      ) : null}
      {!!item.steps && (
        <div className="walk">
          <h2>{item.video ? 'Example — Enemy Support' : 'Steps'}</h2>
          <ol className="steps">
            {item.steps.map((text, i) => {
              const step = (
                <>
                  <span className="num" aria-hidden="true">
                    {i + 1}
                  </span>
                  <span>
                    <Text text={text} />
                  </span>
                </>
              );
              return (
                <li key={i}>
                  {item.video ? (
                    <button
                      className={'step' + (current === i ? ' current' : '')}
                      onClick={() => play(times[i])}
                    >
                      <span className="sr-only">Play step {i + 1}. </span>
                      {step}
                      <small>0:0{times[i]}</small>
                    </button>
                  ) : (
                    step
                  )}
                </li>
              );
            })}
          </ol>
          {item.video && (
            <a className="gold" href="#practice">
              <Icon name="cursor" size={18} />
              Try on the board
            </a>
          )}
        </div>
      )}
    </div>
  );
}

export function Body({ item }: { item: Article }) {
  return (
    <>
      <p className="lead">
        <Text text={item.answer} />
      </p>
      {(item.image || item.video || item.steps) && <Example item={item} />}
      {item.sections?.map(([heading, text]) => (
        <section className="prose" key={heading}>
          <h2>{heading}</h2>
          <p>
            <Text text={text} />
          </p>
        </section>
      ))}
      {item.details?.map(([heading, text]) => (
        <details key={heading}>
          <summary>{heading}</summary>
          <p>
            <Text text={text} />
          </p>
        </details>
      ))}
      {item.note && (
        <div className="note">
          <Icon name="info" size={17} />
          <span>
            <Text text={item.note} />
          </span>
        </div>
      )}
    </>
  );
}
